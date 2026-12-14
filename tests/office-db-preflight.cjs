const assert=require("node:assert/strict");
const {evaluate,tables,fields,migrationCandidates,primaryKeys,foreignKeys,uniqueKeys}=require("../scripts/office-db-preflight.cjs");
const fixture=()=>({ledger:true,relations:tables.map(name=>({name,rls:true,anon_access:false,authenticated_access:false})),cols:Object.entries(fields).flatMap(([table_name,columns])=>columns.map(column_name=>({table_name,column_name}))),constraints:[...primaryKeys.map(table_name=>({table_name,kind:"p",validated:true,source_column:"id"})),...foreignKeys.map(([table_name,source_column,target_table,delete_action])=>({table_name,kind:"f",validated:true,source_column,target_schema:"public",target_table,target_column:"id",delete_action}))],indexes:uniqueKeys.map(([table_name,columns])=>({table_name,columns,valid:true,unique_index:true,unconditional:true}))});
assert.equal(evaluate(fixture()).status,"PASS");
assert.equal(evaluate({...fixture(),ledger:false}).status,"FAIL");
const missing=fixture();missing.relations.pop();assert.equal(evaluate(missing).status,"FAIL");
const rls=fixture();rls.relations[0].rls=false;assert.equal(evaluate(rls).status,"FAIL");
const anon=fixture();anon.relations[0].anon_access=true;assert.equal(evaluate(anon).status,"FAIL");
const authenticated=fixture();authenticated.relations[0].authenticated_access=true;assert.equal(evaluate(authenticated).status,"FAIL");
const column=fixture();column.cols.pop();assert.equal(evaluate(column).status,"FAIL");
const unknown=fixture();delete unknown.relations[0].authenticated_access;assert.equal(evaluate(unknown).status,"FAIL");
console.log("8 metadata preflight fixtures passed");

const supabaseOnly={...fixture(),ledger:false,history:{supabaseLedgerPresent:true,repoNames:["20261201_test_a","20261202_test_b"],supabaseNames:["test_a"]}};
const report=evaluate(supabaseOnly);
assert.equal(report.status,"PASS");
assert.equal(report.releaseStatus,"NOT_READY_UNTIL_INDEPENDENT_MIGRATION_RECONCILIATION");
assert.equal(report.migrationHistory.candidates[0].status,"NAME_MATCH_ONLY");
assert.equal(report.migrationHistory.candidates[1].status,"RECONCILIATION_REQUIRED");
assert.equal(migrationCandidates(["20260101_abc"],["abc"])[0].status,"NAME_MATCH_ONLY");
console.log("5 additional migration ledger classification assertions passed");

const noPk=fixture();noPk.constraints.shift();assert.equal(evaluate(noPk).status,"FAIL");
const noFk=fixture();noFk.constraints.pop();assert.equal(evaluate(noFk).status,"FAIL");
const wrongDelete=fixture();wrongDelete.constraints.at(-1).delete_action="c";assert.equal(evaluate(wrongDelete).status,"FAIL");
const invalidFk=fixture();invalidFk.constraints.at(-1).validated=false;assert.equal(evaluate(invalidFk).status,"FAIL");
const partial=fixture();partial.indexes[0].unconditional=false;assert.equal(evaluate(partial).status,"FAIL");
const duplicate=fixture();duplicate.indexes.pop();assert.equal(evaluate(duplicate).status,"FAIL");
console.log("6 additional relational integrity preflight assertions passed");
