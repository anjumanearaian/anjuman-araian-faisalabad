# AEA-BK-02 — Online Backup Activation: Owner Steps

**Issue #68 · PR #111 (existing implementation) · GOV-01/03/05/09/10/11/12/13 · 21 December 2026**

## Where things stand (verified read-only, 21 Dec 2026)

| Part | Status |
|---|---|
| Backup engine (`scripts/recovery/backup.mjs`), private worker (`cloud-worker.mjs`), API (`/api/online-backup`), Admin panel | Written; worker tests 9/9 pass |
| Database restricted role `aea_backup` | Exists — login, **not** superuser, **no** RLS bypass |
| Database scope | 116 MB, 44 public tables. Supabase Auth users 0, Storage buckets 0, objects 0 (so Auth/Storage need no separate export today) |
| Files (photos, CNIC images, documents) | Vercel Blob — exported by the engine with a read token |
| Private worker repository `anjumanearaian/anjuman-private-recovery` | **Not found / not accessible** — must be created by the owner |
| Vercel settings `AEA_BACKUP_ACTIONS_TOKEN`, `AEA_ONLINE_BACKUP_ENABLED` | **Not set** → Admin panel shows "Online backup is not configured" |
| Workflow template | Fixed in this PR: installs PostgreSQL 17 client (hosted runners ship an older `pg_dump`, which made the first run fail), actions pinned by commit SHA |

The application repository is **public**. Backups must never run in it, and no backup file, password or key may ever be committed to it.

## Steps only the owner can do (never paste a password, token or key into chat)

### 1. Create the private worker repository
GitHub → New repository → owner `anjumanearaian`, name **`anjuman-private-recovery`**, visibility **Private**. Add only the recovery custodians as collaborators.

### 2. Add the workflow
In that private repository create the file `.github/workflows/aea-backup.yml` with the exact contents of `scripts/recovery/aea-backup.yml.example` from the application repository (after this PR is merged). Settings → Environments → create **`production-backup`** (optionally require a reviewer).

### 3. Repository variable
Private repo → Settings → Secrets and variables → Actions → **Variables** → `AEA_SOURCE_SHA` = the full 40-character commit ID of the reviewed application `main` commit that contains this PR.

### 4. Environment secrets (in `production-backup`)
| Secret | What to put (you type it in GitHub's form) |
|---|---|
| `AEA_PG_SERVICE` | A `pg_service.conf` section named `[aea_backup]` with host, port, dbname, user `aea_backup`, `sslmode=verify-full` for the Supabase project `xtbxxqivmzadomabtjzv` (use the Supabase **session pooler / direct** connection details) |
| `AEA_PG_PASS` | One `.pgpass` line for that host/port/db with user `aea_backup` and its password |
| `AEA_PG_CA` | Supabase's database CA certificate (Supabase → Project Settings → Database → SSL certificate download) |
| `AEA_BACKUP_SETTINGS` | JSON with exactly: `recipient` (your **public** age key `age1…`), `project` `prj_V4tbK3RuhC6HvyROG27AnmRLMRgq`, `team` `team_XwplSk9vgb7ZXntfxlubtzLd`, `vercelToken` (read-only Vercel token), `blobToken` (Vercel Blob read token) |

The **private** age key that decrypts backups never goes online. Keep two offline copies (e.g. on `E:\Anjuman-Recovery` and on a second device/paper in a safe place). If you lose it, no backup can be opened.

### 5. Let the website start backups
- GitHub → Settings → Developer settings → **Fine-grained token**: Resource owner `anjumanearaian`, **Only select repositories → `anjuman-private-recovery`**, permissions **Actions: Read and write**, **Metadata: Read**. Set an expiry (e.g. 90 days) and a reminder to rotate.
- Vercel → project → Settings → Environment Variables → **Production only**:
  `AEA_BACKUP_ACTIONS_TOKEN` = that token; `AEA_ONLINE_BACKUP_ENABLED` = `true`. Then redeploy production.

> Deploy note: production `main` now also contains PR #118 (Historical Members). Its database migration `20261221170000_historical_membership_basis` **must be applied before any production redeploy**, or member pages will fail.

## First run and acceptance (I can do the checks once given access)
1. Admin → Online Backup → **Refresh** → **Create encrypted backup**. Wait for "success".
2. **Download archive & receipt** → save to `E:\Anjuman-Backup`. Compare the file's SHA-256 with the receipt (`Get-FileHash` in PowerShell, or the existing `verify.mjs`).
3. Independent restore test on the local recovery PostgreSQL (`E:\Anjuman-Recovery`, existing kit) — decrypt with the offline key, restore, compare member/payment/finance counts and Blob file count with production.
4. Record in Issue #68: filename, date/time (PKT), size, SHA-256, restore result.
5. Only then uncomment the Sunday 11:00 PM schedule in the private workflow.

## What is not built yet (honest scope)
Admin-panel **upload of an archive, integrity check of an uploaded archive, test restore, selective recovery and full online recovery** (spec §4/§9/§10) are not implemented. They require a secured recovery environment holding the decryption key, which must not be the public website. These belong to a follow-up after the backup itself is verified; until then restore is done with the existing local recovery kit.
