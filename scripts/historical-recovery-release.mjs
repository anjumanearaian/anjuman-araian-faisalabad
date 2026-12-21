// AEA-068 / GOV-01/04/05/09/11/12/14/15.
// Print-only release aid; never connects to any database.
// NOT authorization to execute. Require current encrypted backup, isolated
// restore, independent QA and release approval before actual production use.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const path=new URL('../backend/prisma/migrations/20261220113000_legacy_incomplete_identity_recovery/migration.sql',import.meta.url);
const sql=readFileSync(path,'utf8');
const gitBlob=createHash('sha1').update('blob '+Buffer.byteLength(sql)+'\0').update(sql).digest('hex');
if(gitBlob!=='4cdfc959944e0acdfc5031103238254dcb1efb7a') throw Error('Reviewed migration changed. Re-review instead.');
const body=sql.match(/RETURNS trigger AS \$\$([\s\S]*?)\$\$ LANGUAGE plpgsql/);
if(!body||!body[1].includes('AEA-068-HISTORICAL-RECOVERY-04')) throw Error('Missing recovery marker');
const target=createHash('md5').update(body[1]).digest('hex');
const baseline='7b607120bf3a1f257447dd387396e110';
const oldSql="CREATE OR REPLACE FUNCTION public.require_approved_payment_submission()\n RETURNS trigger\n LANGUAGE plpgsql\n SET search_path TO 'public', 'pg_temp'\nAS $function$\nDECLARE\n  expected_source_type TEXT;\n  source_id TEXT;\n  has_approved BOOLEAN;\n  new_status TEXT;\n  old_status TEXT;\n  guarded_new BOOLEAN;\n  guarded_old BOOLEAN;\nBEGIN\n  IF TG_TABLE_NAME = 'Member' THEN\n    expected_source_type := 'membership';\n  ELSIF TG_TABLE_NAME = 'Business' THEN\n    expected_source_type := 'business';\n  ELSIF TG_TABLE_NAME = 'Matrimonial' THEN\n    expected_source_type := 'matrimonial';\n  ELSE\n    RETURN NEW;\n  END IF;\n\n  source_id := NEW.\"id\";\n  new_status := lower(coalesce(NEW.\"paymentStatus\", 'pending'));\n  old_status := lower(coalesce(OLD.\"paymentStatus\", 'pending'));\n\n  -- Business Directory uses \"received\" as an admin/accounts visual check only.\n  -- Final finance clearance is \"verified\" (or \"recorded\"). Membership and\n  -- matrimonial keep the stricter historical rule where \"received\" is cleared.\n  IF TG_TABLE_NAME = 'Business' THEN\n    guarded_new := new_status IN ('verified','recorded');\n    guarded_old := old_status IN ('verified','recorded');\n  ELSE\n    guarded_new := new_status IN ('received','verified','recorded');\n    guarded_old := old_status IN ('received','verified','recorded');\n  END IF;\n\n  IF guarded_new AND NOT guarded_old THEN\n    SELECT EXISTS (\n      SELECT 1 FROM \"PaymentSubmission\"\n      WHERE \"sourceType\" = expected_source_type\n        AND \"sourceRecordId\" = source_id\n        AND \"status\" = 'approved'\n    ) INTO has_approved;\n\n    IF NOT has_approved THEN\n      RAISE EXCEPTION 'Final payment verification requires Finance approval of the payment proof.';\n    END IF;\n  END IF;\n\n  RETURN NEW;\nEND;\n$function$;";
const guardList=`SELECT c.relname AS table_name,t.tgname,t.tgenabled
FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
JOIN pg_namespace ns ON ns.oid=c.relnamespace
WHERE ns.nspname='public' AND NOT t.tgisinternal
AND t.tgfoid=to_regprocedure('public.require_approved_payment_submission()')
ORDER BY c.relname;`;
function guard(before){
 const fingerprint=before?'md5(pg_get_functiondef(p.oid))':'md5(p.prosrc)';
 const expected=before?baseline:target;
 return `DO $aea$
DECLARE f oid;
BEGIN
 SELECT p.oid INTO f FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname='require_approved_payment_submission'
 AND p.pronargs=0 AND NOT p.prosecdef AND ${fingerprint}='${expected}';
 IF f IS NULL THEN RAISE EXCEPTION 'Unexpected finance function: stop and review'; END IF;
 IF (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
 JOIN pg_namespace ns ON ns.oid=c.relnamespace
 WHERE ns.nspname='public' AND NOT t.tgisinternal AND t.tgfoid=f AND t.tgenabled='O'
 AND (c.relname,t.tgname) IN
 (('Member','trg_member_payment_requires_finance'),('Business','trg_business_payment_requires_finance'),('Matrimonial','trg_matrimonial_payment_requires_finance')))<>3
 OR (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgfoid=f)<>3
 THEN RAISE EXCEPTION 'Unexpected trigger set: stop and review'; END IF;
END;
$aea$;`;
}
function transaction(before,ddl,after){
 return ['-- PRINT ONLY. DO NOT RUN until the #68 release gates pass.',
 'BEGIN;', "SET LOCAL lock_timeout='5s';", "SET LOCAL statement_timeout='30s';",
 'SET LOCAL search_path=public,pg_temp;',before,ddl,after,'COMMIT;',guardList].join('\n');
}
switch(process.argv[2]){
 case '--preflight':
 console.log(`SELECT md5(pg_get_functiondef(p.oid)) AS existing_definition,md5(p.prosrc) AS function_body,
 position('AEA-068-HISTORICAL-RECOVERY-04' in p.prosrc)>0 AS recovery_marker,p.prosecdef AS security_definer
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname='require_approved_payment_submission' AND p.pronargs=0;`);
 console.log(guardList);break;
 case '--print-apply':console.log(transaction(guard(true),sql,guard(false)));break;
 case '--print-rollback':console.log(transaction(guard(false),oldSql,guard(true)));break;
 default:console.error('Usage: node scripts/historical-recovery-release.mjs --preflight | --print-apply | --print-rollback');process.exitCode=2;
}
