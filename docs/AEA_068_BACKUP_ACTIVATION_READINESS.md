# AEA-BK-01 / AEA-068 backup activation readiness (2026-12-19)

GOV-01/05/09/10/11/12. **BLOCKED for production activation**. This change adds a disposable permission regression and does not install SQL, create an archive, alter roles, set Vercel flags, change the backup destination, or deploy.

## Verified read-only checks
- Main at `1a3cc50eee22e3182e399d49b7dec20629254b7d`: Super Admin-only sidebar link is conditional on build flag `VITE_LOCAL_BACKUP=enabled`; otherwise displays Activation pending.
- Vercel project environment variable names: no backup/recovery flag. No values retrieved.
- Production database: restricted `aea_backup` role exists; 44 of 44 public application tables have SELECT coverage; 42 RLS tables have an explicit full-read policy; zero public application tables are writable by the reader in the checked DML privilege set. No dump requested.
- Managed auth users, storage buckets and storage objects: zero in aggregate at inspection; private count-only view `aea_recovery.managed_scope` is absent. This is a hard blocker in existing backup.mjs. Never grant backup role direct managed table access or bypass RLS.
- Previous synthetic CI run 50523091544: Windows package, isolated recovery, isolated ledger and synthetic completion successful. This is not actual Windows installation or live restore evidence. No permanent GitHub release asset identified.
- Designated custodian Windows readiness remains unverified. Check the private E: destination marker, installed kit, libpq service, local protocol, task scheduler, age recipient and escrow, first encrypted archive and independent isolated restore. Record dates and checksums, not data or credentials.

## Release gates
1. Independently review and run the synthetic permission drill for unchanged `scripts/recovery/managed-scope-review.sql`; confirm private schema is not exposed by any Data API. Separately approve installation as a restricted migration.
2. Under an approved quiet window and credential setup, create and verify a protected current archive using the reviewed local kit; test restoration in isolation and maintain a separate recovery inventory for excluded settings and assets. No production restoration.
3. Review role denials, local fixed protocol confirmation/cancel, archive and receipt, schedule and mobile fallback. Obtain independent security review and explicit release approval.
4. Only then set the build flag for Production and redeploy the reviewed revision. Verify real behavior as Super Admin and denied roles. Roll back by disabling flag and redeploying, not by deleting backup data.


## E-drive relocation candidate (2026-12-20)
Custodian screenshot confirmed Disk 0 partitions C: and E:. Move the private Windows workspace, staging, npm cache and approved libpq configuration to E:\Anjuman-Recovery and retain E:\Anjuman-Backup as the archive destination. This does not move Windows, installed tool binaries, Task Scheduler or protocol registry; reinstall and re-register those after Windows replacement. No deletion or credential movement by this change. Verify private ACLs, actual signed-in task permissions, approved credential paths, free space, separate offline copy, first full archive and an independent isolated restore before activation; same physical disk remains a risk. All existing migration and release gates remain.
