# AEA-BK-01/03 | ہفتہ وار، دستی اور ہنگامی بحالی کا طریقہ
GOV-01/05/09/10/11/12. یہ Live activation یا مکمل Backup کی تصدیق نہیں ہے۔

## موجودہ مقامی صورت حال (19 دسمبر 2026)
نگران کے PowerShell نتیجے میں `E:\Anjuman-Backup` موجود نہیں تھا، private settings اور kit کی فائل موجود تھیں، جبکہ weekly task کا کوئی نتیجہ ظاہر نہیں ہوا۔ Settings کے مواد، encryption، keys، credentials، task اور بحالی کی تصدیق ابھی باقی ہے۔ اسکرین شاٹ میں کوئی credential یا ممبر ریکارڈ شامل نہیں کیا گیا۔

## ایک ہی نظام، دو طریقے
- ہفتہ وار: Task Scheduler، اتوار رات 11 بجے پاکستان، مقررہ Windows صارف سائن اِن اور درست encrypted drive متصل ہو۔ کمپیوٹر دستیاب نہ ہونے پر مقررہ catch-up اور retry کی جانچ کریں۔
- دستی: Super Admin کے sidebar میں Data Recovery & Backup۔ Fixed local protocol کھلے، صرف اپنی درخواست پر BACKUP درج کریں؛ فائل ویب براؤزر یا چیٹ میں نہیں آتی۔ اگر بٹن دستیاب نہ ہو تو reviewed kit میں `powershell.exe -NoProfile -File .\windows.ps1 -Mode Confirm` اسی نگران کے Windows account سے چلائیں، مگر صرف configuration اور activation prerequisites پورے ہونے پر۔
- بٹن کی activation شرط: count-only DB gate کی علیحدہ منظوری اور تنصیب، protected archive، independent isolated restore، Windows protocol/task acceptance، security/release approval۔ محض flag آن نہ کریں۔
- نئی `Check-BackupReadiness.ps1` صرف nonsecret status دکھاتی ہے۔ یہ کسی database سے connect، فائل create، settings تبدیل یا backup شروع نہیں کرتی۔ BitLocker نامعلوم ہونے پر حفاظت تصدیق شدہ نہیں مانی جاتی۔ Matching PostgreSQL version، key escrow، provider access اور ACLs الگ چیک کریں۔

## محفوظ فولڈر
اصل approved drive اور settings.destination کا اتفاق مقامی طور پر چیک کریں۔ BitLocker یا مساوی جائز encryption، دستیاب جگہ اور نجی permissions کی تصدیق کے بعد ہی منتخب drive پر folder اور `AEA-DESTINATION.txt` (صرف AEA-BK-01) بنائیں۔ غلط موجودہ marker overwrite، drive format یا credentials copy نہ کریں۔ Settings میں secret values chat/GitHub میں نہ ڈالیں۔

## پہلی تنصیب
Reviewed kit کی permanent directory میں Windows PowerShell 5.1 سے `Install-Weekly.ps1` چلائیں۔ یہ synthetic checks کے بعد BACKUP کی تصدیق مانگتا ہے۔ پہلی حقیقی archive اور JSON receipt چیک کریں۔ Restore independent طور پر verified ہونے سے پہلے RESTORED مت لکھیں؛ installer schedule رجسٹر نہیں کرے گا۔ اس کے بعد task اور local protocol test کریں۔ پہلے حقیقی ہفتہ وار run کی receipt چیک کریں۔

## نقصان یا ہیکنگ کی صورت میں بحالی
1. Site edits/mail/payment jobs روک کر موجودہ خراب حالت اور audit logs کی محفوظ copy رکھیں؛ مشتبہ credentials revoke/rotate اور MFA review کریں۔ متاثرہ host پر recovery key نہ کھولیں۔
2. آف لائن محفوظ archive/receipt اور الگ custody register سے checksum verify کریں: `node verify.mjs PATH.tar.age`۔ یہ restoration نہیں ہے۔
3. الگ صاف encrypted workspace میں offline recovery identity سے archive decrypt کریں؛ tar listing inspect اور صرف نئی نجی directory میں extract کریں۔ `node verify.mjs PATH.tar.age EXTRACTED_DIR` دوبارہ چلائیں۔ اصل production DB پر restore ہرگز نہ چلائیں۔
4. منظور شدہ isolated نئی خالی DB میں matching PostgreSQL، extensions اور reviewed roles استعمال کرتے ہوئے `pg_restore --exit-on-error --single-transaction` سے database.dump restore کریں۔ Git bundle سے درج شدہ deployment SHA استعمال کرکے test build، object map اور permissions validate کریں۔ Mail/webhooks/cron/payment off رکھیں۔ Member IDs، financial totals، records، photos/documents، admin/session اور denied access verify کریں۔
5. الگ reviewer سے restore sign-off، recent changes/transactions reconcile اور explicit cutover منظوری لیں۔ پھر reviewed code deploy اور connection settings securely switch کریں؛ previous deployment rollback محفوظ رکھیں۔ Recovery key یا database dumps کبھی browser، chat یا GitHub میں نہ ڈالیں۔
6. حساس backup کے لیے کم از کم ایک disconnected encrypted copy اور دو الگ offline recovery key copies رکھیں۔ 8 weekly اور 12 month-end copies اور pre-change backups مجوزہ retention ہیں؛ کوئی automatic delete نہیں۔ ہر ہفتے status.mjs/receipt verify، ماہانہ isolated restore drill اور تبدیلی سے پہلے تازہ backup۔ ہفتہ وار backup کا مطلب ممکنہ طور پر آخری سات دن کی تبدیلیوں کا خسارہ ہے؛ اہم entries کے بعد دستی backup لیں۔

یہ archive public application schema، Git source، منتخب Vercel metadata اور eligible public uploads تک محدود ہے؛ external secrets، provider-managed auth/storage (اگر scope بدلے)، DNS/MFA recovery، private external assets اور GitHub issue discussions الگ محفوظ inventory چاہتی ہیں۔


## E Drive candidate (2026-12-20)
`E:\Anjuman-Recovery` is the proposed fixed private Windows installation and staging root; `E:\Anjuman-Backup` remains the encrypted archive root. C: and E: are partitions on Disk 0 per custodian screenshot. See the E-only Windows install section of the recovery README. No settings or data have been moved. Retain the old installation until verified acceptance.