# انجمن فیصل آباد | مقامی بحالی کی مشق
AEA-BK-02 • GOV-01/02/05/09/10/11/12/13 • 12 December 2026

یہ پیکیج ڈویلپر کے لیے ہے۔ اس میں ویب سائٹ کا کوڈ ہے۔ اصل ریکارڈ کی محفوظ کاپی الگ بنانی ہوگی۔ یہ مشق اصل ویب سائٹ پر کوئی تبدیلی نہیں کرتی۔ ٹیسٹ ڈیٹابیس عارضی ہے۔ اسے بند کرنے سے تمام ٹیسٹ اندراجات ختم ہو جائیں گے۔

## موجودہ لیپ ٹاپ پر مشق
1. موجودہ کمپیوٹر پر Ubuntu Linux یا Windows کے اندر Ubuntu WSL2 استعمال کریں۔ Linux میں مقامی Docker Engine اور Compose plugin درکار ہیں۔ Docker Desktop، پیڈ ہوسٹنگ، کریڈٹ کارڈ یا کلاؤڈ سرور کی ضرورت نہیں۔
2. مکمل پیکیج الگ فولڈر میں کھولیں۔ Windows میں Ubuntu ٹرمینل استعمال کریں۔ اصل ویب سائٹ کی چابیاں، ممبران کا ڈیٹا یا بیک اپ اس فولڈر میں نہ رکھیں۔
3. پیکیج کے مرکزی فولڈر میں درج ذیل کمانڈ چلائیں۔ پہلی مرتبہ انٹرنیٹ اور خالی ڈسک کی ضرورت ہے۔

```sh
sh recovery-local/local.sh start
```

4. کامیاب جانچ کے بعد اسی کمپیوٹر میں http://127.0.0.1:8787 کھولیں۔ اس میں صرف مقامی مطالعے کی سہولت ہے۔ تبدیلی، لاگ اِن، ای میل اور ادائیگی بند ہیں۔ تصاویر کے بیرونی لنکس بھی بند رہیں گے۔
5. مشق کے بعد یہ کمانڈ چلائیں۔

```sh
sh recovery-local/local.sh stop
```

## Developer runbook
Use a clean, reviewed source archive only. Use a trusted local Linux engine with Compose v2.24+ and a current Docker Engine (28+), openssl, curl and Linux line endings. Run in the repository root. The Dockerfile-specific ignore file is necessary. No remote builder, registry push, paid add-on, analytics collector or scheduled build is required. Do not use the production environment or publish ports beyond loopback. Do not start a second copy under the same Compose name. Local build downloads may consume metered bandwidth. WSL2 users can run the browser inside Linux if loopback forwarding is unavailable. Keep the database port unpublished.

- Start builds two images from the reviewed source, including an empty Prisma schema generated at build time. Only the local read-only preview is exposed. The database uses tmpfs. The launcher regenerates synthetic credentials on each start. No live dump or Vercel key is loaded. No cron or recurring site checks are installed.
- The rehearsal checks API health, core tables, HTML, blocked mutations and automation. It exports the synthetic schema, restores into a scratch database and verifies a test marker through pg_dump and pg_restore. Look for “Synthetic PostgreSQL round trip passed” followed by the localhost URL. If any step fails, save the error without secrets, stop the stack, and resolve before accepting the kit. Never substitute a real database in this exercise.
- No direct upgrade, real restore, full Vercel routing, email delivery, payment, login or production failover is provided. Platform-specific SQL, triggers, roles, storage, custom migrations and grants require separate review. For real disaster recovery follow scripts/recovery/README.md with an approved isolated environment. Keep encrypted archives and offline keys separate from the source. No live launch until separate restore, data reconciliation, role tests, independent signoff and owner approval.
- Weekly backups remain independent of Docker. Run this rehearsal manually before release and after dependency changes. Record source revision, time, operator, build outcome and restore result. For repeat drills on the same machine with the same reviewed revision, preserve Docker's local build cache. Stop after each drill. No paid infrastructure was provisioned.
- QA evidence: clean app build and host smoke with ephemeral PostgreSQL 17 over loopback using test host substitution. Docker build, Compose networking and in-container pg_dump restore require a local engine. Status PARTIALLY COMPLETE.

## Windows test launcher (GOV-01/05/09/11)

Windows پر صرف مقامی Linux Engine استعمال کریں۔ Node.js 22، Docker CLI، Linux Engine 28+ اور Compose 2.24+ درکار ہیں۔ پہلے Check-Docker-Test.cmd کھولیں۔ اگر چیک کامیاب ہو تو Start-Docker-Test.cmd میں START لکھیں۔ پہلی مرتبہ ڈاؤن لوڈ کے لیے انٹرنیٹ درکار ہے۔ کامیاب ٹیسٹ کے بعد http://127.0.0.1:8787 کھولیں۔ آخر میں Stop-Docker-Test.cmd چلائیں۔ یہ مشق عارضی ہے۔ اصل ڈیٹابیس، پاس ورڈ یا بیک اپ اس فولڈر میں نہ رکھیں۔

Use the local default or desktop-linux Windows named pipe and default local builder only. No remote builders. The alternative Ubuntu launcher remains available. Command routing tested with a stub CLI only. Actual Windows and Docker runtime tests remain pending.
