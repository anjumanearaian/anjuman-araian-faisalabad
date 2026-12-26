"""Issue #68 independent browser + real API + disposable PostgreSQL QA.

All requests target a loopback fixture. Only outbound email is mocked (provider boundary);
no payment provider, production data or external browser request is used.
"""
import base64
import csv
import io
import json
import os
import re
import subprocess
import time
import shutil
from pathlib import Path
from urllib.parse import urlsplit

import pytest
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:43168"
DB = "postgresql://postgres:synthetic_only@127.0.0.1:5432/aea_independent_qa"
assert os.environ.get("GITHUB_ACTIONS") == "true"
assert os.environ.get("AEA_INDEPENDENT_AUDIT") == "1"
assert os.environ.get("DATABASE_URL") == DB
PASSWORD = "Synthetic-AEA-Only-2026!"
_last_api = 0.0

def pace():
    # Respect the real API's 100 requests/minute loopback limiter; never spoof an IP.
    global _last_api
    time.sleep(max(0.0, 0.72 - (time.monotonic() - _last_api)))
    _last_api = time.monotonic()

PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=")
ROUTES = sorted({"/"} | {"/" + p for p in re.findall(r'\bpath:\s*"([^"]+)"', Path("src/app/routes.ts").read_text()) if p != "*" and ":" not in p})
ROUTE_PATTERNS = [re.compile("^/" + re.sub(r"/?:\w+\?", r"(?:/[^/]+)?", re.sub(r":\w+(?![\w?])", "[^/]+", p)) + "/?$") for p in re.findall(r'\bpath:\s*"([^"]+)"', Path("src/app/routes.ts").read_text()) if p != "*"]

def sql(query):
    return subprocess.check_output(["psql", DB, "-XAt", "-v", "ON_ERROR_STOP=1", "-c", query], text=True).strip()

def financial_snapshot():
    return sql("""SELECT json_build_array(
      (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY id),'[]') FROM "PaymentSubmission" p),
      (SELECT coalesce(jsonb_agg(to_jsonb(f) ORDER BY id),'[]') FROM "FinanceTransaction" f))::text""")

def response_ok(response, codes=(200, 201)):
    assert response.status in codes, f"{response.request.method if hasattr(response, 'request') else 'HTTP'} {urlsplit(response.url).path}: {response.status}, expected {codes}"
    return response.json()

def headers(token):
    return {"Authorization": "Bearer " + token}

def request(api, method, path, token=None, data=None):
    assert path.startswith("/api/"), "Only loopback API paths are permitted"
    pace()
    return api.fetch(BASE + path, method=method, headers=headers(token) if token else {}, data=data, max_redirects=0)

@pytest.fixture(scope="session")
def pw():
    with sync_playwright() as p:
        yield p

@pytest.fixture(scope="session")
def browser(pw):
    executable = os.environ.get("BROWSER_PATH") or shutil.which("google-chrome") or shutil.which("chromium")
    assert executable, "A supported local Chromium executable is required"
    b = pw.chromium.launch(executable_path=executable)
    yield b
    b.close()

@pytest.fixture(scope="session")
def api(pw):
    context = pw.request.new_context(base_url=BASE)
    yield context
    context.dispose()

@pytest.fixture(scope="session")
def tokens(api):
    result = {}
    for role in ("super_admin", "admin", "welfare_manager", "finance_secretary"):
        body = response_ok(request(api, "POST", "/api/auth/admin/login", data={"username":role+"@example.invalid", "password":PASSWORD}))
        assert body["user"]["role"] == role
        result[role] = body["token"]
    # Every part of the website is open for the other tests; the closed state has its own test.
    for part in ("coupons", "bazaar"): response_ok(request(api, "PUT", "/api/site-parts", result["super_admin"], {"key": part, "open": True}))
    return result

def new_page(browser, width, token=None, role=None):
    context = browser.new_context(viewport={"width":width,"height":900}, service_workers="block", reduced_motion="reduce")
    def local_only(route):
        url=urlsplit(route.request.url)
        if url.netloc != "127.0.0.1:43168":
            return route.abort()
        if url.path.startswith("/api/"):
            pace()
        return route.continue_()
    context.route("**/*", local_only)
    if token:
        context.add_init_script("sessionStorage.setItem('araian_admin_token',"+json.dumps(token)+");sessionStorage.setItem('araian_admin_role',"+json.dumps(role)+");")
    return context, context.new_page()

def open_route(page, path):
    assert path.startswith("/") and not path.startswith("//")
    response = page.goto(BASE + path, wait_until="domcontentloaded")
    assert response and response.status == 200, f"{path}: document response missing/failed"
    expect(page.locator("#root > *").first).to_be_attached(timeout=15000)
    expect(page.locator("body")).not_to_contain_text("Unexpected Application Error", timeout=5000)
    expect(page.locator("body")).not_to_contain_text("Page Not Found", timeout=5000)

@pytest.mark.parametrize("width",[390,1366])
@pytest.mark.parametrize("path",ROUTES)
def test_declared_routes_and_internal_links(browser,path,width):
    context,page=new_page(browser,width)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    try:
        open_route(page,path)
        assert not errors, f"{path}: browser exception: {errors}"
        # Inventory every rendered same-origin navigation target (no destructive click).
        links = page.locator("a[href]").evaluate_all("(els)=>els.map(a=>a.getAttribute('href'))")
        for link in links:
            u=urlsplit(link)
            if u.scheme or u.netloc or not u.path.startswith("/") or u.path.startswith(("/api/","/uploads/","/images/","/members/verify/")) or Path(u.path).suffix:
                continue
            assert u.path == "/" or any(p.fullmatch(u.path) for p in ROUTE_PATTERNS), f"{path}: unregistered internal link {u.path}"
        # Wide admin tables may scroll inside a container; the page itself should fit.
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 4"), f"{path}: viewport overflow ({width}px)"
    finally:
        context.close()

@pytest.mark.parametrize("alias,fragment",[("/president-message","president"),("/secretary-message","secretary")])
def test_leadership_aliases(browser,alias,fragment):
    context,page=new_page(browser,390)
    try:
        open_route(page,alias)
        expect(page.locator("#"+fragment)).to_be_visible(timeout=10000)
        assert urlsplit(page.url).path=="/leadership-messages"
        assert urlsplit(page.url).fragment==fragment
    finally:
        context.close()

def test_unregistered_route(browser):
    context,page=new_page(browser,390)
    try:
        page.goto(BASE+"/__synthetic_missing_route__")
        expect(page.get_by_text("Page Not Found",exact=True)).to_be_visible()
    finally:
        context.close()

def test_api_permissions(api,tokens):
    for endpoint in ("/api/members/historical","/api/governance/summary","/api/finance/payment-submissions"):
        assert request(api,"GET",endpoint).status==401
    assert request(api,"GET","/api/members/historical",tokens["welfare_manager"]).status==403
    assert request(api,"GET","/api/members/historical",tokens["finance_secretary"]).status==403
    assert request(api,"GET","/api/governance/summary",tokens["finance_secretary"]).status==403
    assert request(api,"GET","/api/finance/payment-submissions",tokens["welfare_manager"]).status==403
    response_ok(request(api,"GET","/api/governance/public/leadership"))
    assert request(api,"GET","/api/governance/public/meetings/not-real/document.pdf").status==404

def upload(api,token,category):
    pace()
    response=api.post(BASE+"/api/upload",headers=headers(token),multipart={"category":category,"file":{"name":"synthetic.png","mimeType":"image/png","buffer":PNG}})
    url=response_ok(response)["url"]
    assert url.startswith("/api/files/"),"Fixture must use local database storage"
    return url

def historical_payload(code):
    return {"fullName":"Synthetic Historical "+code,"fatherName":"Synthetic Father", "cnic":"00000-0000001-1",
        "phone":"03000000001","email":"historical-"+code.lower()+"@example.invalid","address":"Synthetic fixture address",
        "city":"Faisalabad","gender":"male","dob":"1970-01-01","membershipType":"patron","memberNo":code,
        "sourceType":"original_register","sourceReference":"Synthetic original register 1", "reason":"Synthetic office decision only",
        "originalAdmissionDate":"2000","approveNow":True}

def test_historical_browser_add_edit_card(api,tokens,browser):
    before=financial_snapshot()
    ctx,page=new_page(browser,1366,tokens["super_admin"],"super_admin")
    code="QA-HIST-UI-001"
    try:
        open_route(page,"/admin/members")
        page.get_by_role("button",name="Historical Members",exact=True).click()
        page.get_by_role("button",name="Add Historical Member",exact=True).click()
        form=page.get_by_role("region",name="Add historical member")
        payload=historical_payload(code)
        for label,key in [("Full name *","fullName"),("Father name *","fatherName"),("Phone *","phone"),("CNIC (13 digits, optional)","cnic"),("Email (optional)","email"),("Address","address"),("Date of birth","dob"),("Original Member No (only if evidenced)","memberNo"),("Register / evidence reference *","sourceReference"),("Office decision note * (min 10 characters)","reason")]:
            form.get_by_label(label,exact=True).fill(payload[key])
        form.get_by_label("True original category *").select_option("patron")
        with page.expect_response(lambda r:"members__historical" in r.url and r.request.method=="POST",timeout=20000) as event:
            form.get_by_role("button",name="Save Historical Member").click()
        data=response_ok(event.value)
        assert data["status"]=="approved" and data["membershipBasis"]=="historical"
        expect(page.get_by_text(code,exact=True)).to_be_visible()
        member_id=data["id"]
        # Approval is independent of finance and repeat addition cannot duplicate the record.
        assert request(api,"POST","/api/members/historical",tokens["super_admin"],payload).status==409
        assert request(api,"POST","/api/members/historical",tokens["admin"],payload).status==403
        assert request(api,"POST","/api/members/historical",tokens["welfare_manager"],payload).status==403
        row=page.get_by_role("row").filter(has_text=code)
        row.get_by_role("button",name="Open / Edit Profile").click()
        expect(page.get_by_role("heading",name="Edit Member Record")).to_be_visible()
        expect(page.get_by_text("Membership basis · Historical (no finance fields)",exact=True)).to_be_visible()
        page.get_by_label("Full Address",exact=True).fill("Updated synthetic address")
        page.on("dialog",lambda d:d.accept())
        with page.expect_response(lambda r:r.request.method=="PATCH" and ("members__"+member_id) in r.url,timeout=20000) as saved:
            page.get_by_role("button",name="Save Profile Only").click()
        assert saved.value.status==200
        front=upload(api,tokens["super_admin"],"member-cnicFrontUrl")
        back=upload(api,tokens["super_admin"],"member-cnicBackUrl")
        assert api.get(BASE+front).status==401
        assert api.get(BASE+front,headers=headers(tokens["finance_secretary"])).status==403
        response_ok(request(api,"PATCH","/api/members/"+member_id,tokens["super_admin"],{"cnicFrontUrl":front,"cnicBackUrl":back,"showOnWeb":True,"visibility":"public","paymentStatus":"recorded"}))
        state=sql("SELECT concat_ws('|',status,\"membershipBasis\",\"paymentStatus\",\"memberNo\",address) FROM \"Member\" WHERE \"memberNo\"='QA-HIST-UI-001'")
        assert state=="approved|historical|pending|QA-HIST-UI-001|Updated synthetic address",state
        assert financial_snapshot()==before,"Historical workflow changed financial history"
        for width in (390,1366):
            cardctx,card=new_page(browser,width)
            try:
                result=card.goto(BASE+"/members/verify/"+code)
                assert result.status==200
                expect(card.locator("#member-code")).to_have_text(code)
                expect(card.locator("#verification-qr")).to_be_visible()
                assert card.locator("#verification-qr").get_attribute("src").startswith("data:image/svg+xml;base64,")
                assert "00000-0000001-1" not in card.content()
                assert "Updated synthetic address" not in card.content()
                assert "historical-qa-hist-ui-001@example.invalid" not in card.content()
                expect(card.locator("#download-card")).to_be_visible()
            finally:
                cardctx.close()
        # Canonical role assignment must feed the public governance and card projections.
        unit=response_ok(request(api,"POST","/api/governance/units",tokens["admin"],{"name":"Synthetic QA Cabinet","type":"cabinet"}))
        role=response_ok(request(api,"POST","/api/governance/roles",tokens["super_admin"],{"designation":"Synthetic QA Role","displayOrder":1}))
        assignment=response_ok(request(api,"POST","/api/governance/assignments",tokens["admin"],{"memberId":member_id,"organizationId":unit["id"],"role":role["designation"]}))
        assert assignment["memberId"]==member_id
        leadership=response_ok(request(api,"GET","/api/governance/public/leadership"))
        assert "Synthetic QA Role" in json.dumps(leadership)
        assert "Synthetic QA Role" in api.get(BASE+"/members/verify/"+code).text()
        open_route(page,"/admin/operations")
        expect(page.get_by_text("Governance & Operations",exact=False).first).to_be_visible()
        # Historical status authority should not fail an idempotent approval due to payment.
        assert request(api,"PATCH","/api/members/"+member_id+"/status",tokens["super_admin"],{"status":"approved"}).status==200
    finally:
        ctx.close()

def test_registration_upload_finance(api,tokens):
    email="synthetic-registration@example.invalid"
    response_ok(request(api,"POST","/api/auth/email/request-otp",data={"email":email}))
    otp=json.loads((Path(os.environ["RUNNER_TEMP"])/"aea-test-otp.json").read_text())
    assert otp["to"]==email
    session=response_ok(request(api,"POST","/api/auth/email/verify-otp",data={"email":email,"code":otp["code"]}))
    assert request(api,"POST","/api/auth/email/verify-otp",data={"email":email,"code":otp["code"]}).status==400
    token=session["token"]
    front=upload(api,token,"member-cnicFrontUrl")
    back=upload(api,token,"member-cnicBackUrl")
    proof=upload(api,token,"member-paymentProofUrl")
    photo=upload(api,token,"member-photoUrl")
    assert api.get(BASE+front,headers=headers(token)).status==200
    assert api.get(BASE+front).status==401
    body={"fullName":"Synthetic Registration","fatherName":"Synthetic Parent","cnic":"00000-0000002-1","dob":"1980-01-01",
       "gender":"male","email":email,"phone":"03000000002","address":"Synthetic fixture address","city":"Faisalabad","district":"Faisalabad",
       "province":"Punjab","occupation":"Engineer","education":"University","membershipType":"life","photoUrl":photo,"cnicFrontUrl":front,
       "cnicBackUrl":back,"paymentProofUrl":proof,"paymentSenderName":"Synthetic Registration"}
    body["children"]=[{"fullName":"Synthetic Son","dob":"2010-01-01","education":"Matric","gender":"male"},{"fullName":"Synthetic Daughter","gender":"female"}]
    assert request(api,"POST","/api/members/register",token,{**body,"children":[{"fullName":"X","gender":"other"}]}).status==400
    member=response_ok(api.post(BASE+"/api/members/register",data=body,headers={**headers(token),"X-Heard-About":"YouTube"}))
    assert sorted(c["gender"] for c in member["children"])==["female","male"]
    assert sql(f"""SELECT "customFields"->>'heardAbout' FROM "Member" WHERE id='{member["id"]}'""").strip()=="YouTube"
    assert member["status"]=="pending" and member["paymentStatus"]=="submitted"
    assert request(api,"POST","/api/members/register",token,body).status==409
    assert request(api,"PATCH","/api/members/"+member["id"]+"/status",tokens["welfare_manager"],{"status":"approved"}).status in (400,409)
    pending=response_ok(request(api,"GET","/api/finance/payment-submissions",tokens["finance_secretary"]))
    rows=[r for r in pending if r.get("sourceRecordId")==member["id"]]
    assert len(rows)==1,"Exactly one linked payment submission expected"
    path="/api/finance/payment-submissions/"+rows[0]["id"]+"/review"
    assert request(api,"PATCH",path,tokens["welfare_manager"],{"action":"approve"}).status==403
    custodian=response_ok(request(api,"POST","/api/finance/custodians",tokens["finance_secretary"],{"name":"Synthetic QA Cash","kind":"cash"}))
    response_ok(request(api,"PATCH",path,tokens["finance_secretary"],{"action":"approve","cashBookNo":"QA-CASH-1","reviewNote":"Synthetic proof verified","custodianId":custodian["id"]}))
    assert request(api,"PATCH",path,tokens["finance_secretary"],{"action":"approve","custodianId":custodian["id"]}).status==409
    response_ok(request(api,"PATCH","/api/members/"+member["id"]+"/status",tokens["admin"],{"status":"approved"}))
    me=response_ok(request(api,"GET","/api/members/me",token))
    assert me["id"]==member["id"] and me["status"]=="approved"

def test_finance_figures_agree(api,tokens):
    """GOV-04: database, dashboard, ledger, accounts, reconciliation and CSV show the same money."""
    t=tokens["finance_secretary"]; get=lambda p:response_ok(request(api,"GET","/api/finance/"+p,t))
    for path in ("overview","statement","reconciliation","audit-trail"):
        assert request(api,"GET","/api/finance/"+path,tokens["welfare_manager"]).status==403
    assert request(api,"POST","/api/finance/report",tokens["welfare_manager"],{"report":"income","format":"json"}).status==403
    custodian=response_ok(request(api,"POST","/api/finance/custodians",t,{"name":"Synthetic QA Bank","kind":"organization_account"}))
    # Dated earlier than it was recorded, so later balances must include it.
    response_ok(request(api,"POST","/api/finance/transactions",t,{"type":"expense","partyName":"Synthetic Payee","category":"Office Expense","amount":250.5,
        "custodianId":custodian["id"],"proofUrl":"/uploads/synthetic-proof.png","transactionDate":"2026-01-05"}))
    database=int(sql("""SELECT COALESCE(sum(CASE WHEN direction='debit' THEN -round(amount::numeric*100) ELSE round(amount::numeric*100) END),0)::bigint FROM "FinanceTransaction" WHERE status='posted'"""))
    statement=get("statement?pageSize=100"); overview=get("overview"); match=get("reconciliation")
    for value in (statement["closing"],overview["balance"],get("summary")["balance"],get("custody-summary")["total"],match["ledgerBalance"],match["accountsTotal"]):
        assert round(value*100)==database
    assert statement["rows"][0]["balance"]==statement["closing"]
    oldest=statement["rows"][-1]
    assert oldest["partyName"]=="Synthetic Payee" and oldest["balance"]==-250.5
    only=get("statement?direction=credit&pageSize=100")
    known={r["id"]:r["balance"] for r in statement["rows"]}
    assert only["rows"] and all(known[r["id"]]==r["balance"] for r in only["rows"])
    ledger=financial_snapshot()
    exported=request(api,"POST","/api/finance/report",t,{"report":"general-ledger","format":"csv"})
    assert exported.status==200
    lines=list(csv.DictReader(io.StringIO(exported.body().decode("utf-8-sig"))))
    assert len(lines)==statement["total"]
    assert sum(round(float(r["Credit (+) PKR"] or 0)*100)+round(float(r["Debit (-) PKR"] or 0)*100) for r in lines)==database
    for kind in ("xlsx","pdf"):
        r=request(api,"POST","/api/finance/report",t,{"report":"reconciliation","format":kind})
        assert r.status==200 and len(r.body())>1000
    assert financial_snapshot()==ledger,"Exports must not change finance records"
    assert any(r["action"]=="report_exported" for r in get("audit-trail")["rows"])


def test_fee_management(api,browser,tokens):
    """AEA-68: one fee record, second-officer approval, added category, free period, receipts and history."""
    sec,boss=tokens["finance_secretary"],tokens["super_admin"]
    fees=lambda t=boss:response_ok(request(api,"GET","/api/fees",t))
    send=lambda t,body:request(api,"POST","/api/fees",t,body)
    public=lambda:response_ok(request(api,"GET","/api/settings"))
    assert request(api,"GET","/api/fees",tokens["welfare_manager"]).status==403 and request(api,"GET","/api/fees").status==401
    state=fees(); start=state["membership"]
    assert {t["type"]:t["fee"] for t in start["tiers"]}=={"ordinary":"Rs. 1,000 / year","life":"Rs. 3,000 once","overseas":"$100 / year","overseas_life":"To be set"}
    ledger=financial_snapshot()
    # A general settings save can no longer change a fee.
    site=public(); site["membershipTiers"]=[{"type":"ordinary","name":"Annual Member","fee":"Rs. 1 / year","amount":1,"currency":"PKR","frequency":"year"}]
    response_ok(request(api,"PUT","/api/settings",tokens["admin"],site))
    assert [t["amount"] for t in public()["membershipTiers"] if t["type"]=="ordinary"]==[1000]
    keys=("type","name","description","eligibility","amount","currency","frequency","months","onForm","active")
    tiers=[{k:t[k] for k in keys} for t in start["tiers"]]
    for t in tiers:
        if t["type"]=="ordinary": t["amount"]=1500
    tiers.append({"type":"","name":"Patron-in-Chief","description":"Synthetic","eligibility":"Office decision","amount":100000,"currency":"PKR","frequency":"once","months":None,"onForm":True,"active":True})
    propose={"action":"membership_fees_propose","tiers":tiers,"executiveFee":13000,"business":[{**{k:b[k] for k in ("key","name","amount","memberAmount","benefits","featured","homepage","active")},**({"amount":20000,"benefits":"Synthetic VIP benefits"} if b["key"]=="vip" else {})} for b in start["business"]],"reason":"Synthetic meeting decision","baseVersion":start["version"],"assignedTo":next(o["id"] for o in state["approvers"] if o["role"]=="finance_secretary")}
    assert send(boss,{**propose,"assignedTo":state["me"]["id"]}).status==400,"cannot choose yourself"
    assert send(boss,{**propose,"tiers":tiers[1:]}).status==400,"a used category cannot be deleted"
    waiting=response_ok(send(boss,propose))["membership"]["pending"]
    assert waiting["submittedBy"].startswith("super_admin") and waiting["assignedTo"]==propose["assignedTo"] and not waiting["canApprove"]
    assert [t["amount"] for t in public()["membershipTiers"] if t["type"]=="ordinary"]==[1000],"nothing changes before approval"
    approve={"action":"membership_fees_approve","proposalId":waiting["id"],"baseVersion":start["version"]}
    assert send(boss,approve).status==403,"no self approval"
    assert send(tokens["admin"],approve).status==403
    # Return, then submit again; the returned proposal can no longer be approved.
    assert response_ok(send(sec,{**approve,"action":"membership_fees_reject","reason":"Synthetic correction"}))["membership"]["pending"] is None
    assert send(sec,approve).status==409
    waiting=response_ok(send(boss,propose))["membership"]["pending"]; approve["proposalId"]=waiting["id"]
    context,page=new_page(browser,390,sec,"finance_secretary")
    try:
        open_route(page,"/admin/finance#finance-fees")
        card=page.get_by_role("region",name="Membership and business fee proposal")
        expect(card).to_contain_text("Rs. 1,500 / year",timeout=30000); expect(card).to_contain_text("finance_secretary@example.invalid")
        card.get_by_role("button",name="Approve",exact=True).click()
        expect(page.get_by_text("Approved. The new fee is now in force everywhere.")).to_be_visible(timeout=30000)
        assert page.evaluate("document.documentElement.scrollWidth")<=390,"no sideways scrolling on a phone"
    finally: context.close()
    assert send(sec,approve).status==409,"approved once only"
    now=fees(); live={t["type"]:t for t in public()["membershipTiers"]}
    assert live["ordinary"]["fee"]=="Rs. 1,500 / year" and live["c_patron_in_chief"]["fee"]=="Rs. 100,000 once" and now["membership"]["executiveFee"]==13000
    heads={h["name"]:h for h in response_ok(request(api,"GET","/api/finance/heads?kind=revenue",sec))}
    assert heads["Annual Membership Fee"]["defaultAmount"]==1500 and heads["Patron-in-Chief Membership Fee"]["defaultAmount"]==100000 and heads["Executive Committee Annual Contribution"]["defaultAmount"]==13000
    assert [(b["key"],b["price"]) for b in public()["businessPackages"]]==[("basic","Rs. 1,000 / year"),("premium","Rs. 5,000 / year"),("vip","Rs. 20,000 / year")] and heads["Business Directory vip Listing"]["defaultAmount"]==20000
    assert request(api,"PATCH","/api/finance/heads/"+heads["Annual Membership Fee"]["id"],sec,{"defaultAmount":1}).status==409,"no second place to set a fee"
    assert financial_snapshot()==ledger,"a fee change never touches payments, receipts or the ledger"
    # A member who applied and paid before the change is still fully paid; the new category has its own fee and head.
    member=sql("""INSERT INTO "Member"(id,"memberNo","fullName","fatherName",cnic,dob,gender,"bloodGroup",email,phone,whatsapp,address,city,district,province,occupation,education,"membershipType","memberCell",status,"createdAt","updatedAt")
      VALUES (gen_random_uuid()::text,'SYN-FEE-1','Synthetic Fee Member','Father','35202-7654321-9','1990-01-01','male','O+','synthetic-fee@example.invalid','03000000999','03000000999','Road','Faisalabad','Faisalabad','Punjab','Other','Other','ordinary','male','pending',now()-interval '2 days',now()) RETURNING id""").splitlines()[0]
    sql(f"""INSERT INTO "FinanceTransaction"(id,"transactionNo",type,direction,"partyName","memberId",category,amount,status,"receiptNo","transactionDate","createdAt","updatedAt")
      VALUES (gen_random_uuid()::text,'SYN-TX-1','revenue','credit','Synthetic Fee Member','{member}','Annual Membership Fee',1000,'posted','SYN-RCPT-1',now()-interval '1 day',now(),now())""")
    review=response_ok(request(api,"GET",f"/api/members/{member}/fee-review?type=ordinary",boss))
    assert review["fee"]==1500 and review["exactFull"] is True
    added=response_ok(request(api,"GET",f"/api/members/{member}/fee-review?type=c_patron_in_chief",boss))
    assert added["fee"]==100000 and added["label"]=="Patron-in-Chief" and added["exactFull"] is False
    # New payment proof: the database trigger only knows old prices, so the queue must show the approved fee.
    sql(f"""UPDATE "Member" SET "membershipType"='c_patron_in_chief' WHERE id='{member}'""")
    response_ok(request(api,"PATCH",f"/api/members/{member}",tokens["admin"],{"paymentProofUrl":"/uploads/synthetic-fee-proof.png"}))
    queued=json.loads(sql(f"""SELECT json_agg(json_build_array(category,amount,currency,status)) FROM "PaymentSubmission" WHERE "sourceRecordId"='{member}'""") or "null")
    assert queued in (None,[["Patron-in-Chief Membership Fee",100000,"PKR","pending"]]),queued
    # Matrimonial: free until further orders for members only, then withdrawn; then approved and ended.
    m=fees()["matrimonial"]; base={"action":"matrimonial_fee_propose","member":5000,"nonMember":15000,"freeOpen":True,"freeScope":"members","mandatoryAdvance":False,"reason":"Synthetic free period","baseVersion":m["active"]["version"]}
    p=response_ok(send(boss,base))["matrimonial"]["pending"]
    assert response_ok(send(boss,{"action":"matrimonial_fee_withdraw","proposalId":p["id"],"baseVersion":p["baseVersion"],"reason":"Synthetic withdraw"}))["matrimonial"]["pending"] is None
    p=response_ok(send(boss,base))["matrimonial"]["pending"]; act={"action":"matrimonial_fee_approve","proposalId":p["id"],"baseVersion":p["baseVersion"]}
    assert send(boss,act).status==403
    active=response_ok(send(sec,act))["matrimonial"]["active"]
    assert active["freeNow"] and active["member"]==5000
    assert [x["fee"] for x in public()["matrimonialPackages"]]==["Free until further orders","Rs. 15,000 once"]
    p=response_ok(send(boss,{**base,"freeOpen":False,"baseVersion":active["version"],"reason":"Synthetic end early"}))["matrimonial"]["pending"]
    response_ok(send(sec,{"action":"matrimonial_fee_approve","proposalId":p["id"],"baseVersion":p["baseVersion"]}))
    assert [x["fee"] for x in public()["matrimonialPackages"]]==["Rs. 5,000 once","Rs. 15,000 once"],"normal fee returns by itself"
    trail=[r["action"] for r in response_ok(request(api,"GET","/api/finance/audit-trail",sec))["rows"]]
    assert {"membership_fees_approved","membership_fees_rejected","matrimonial_fee_approved","matrimonial_fee_withdrawn"}<=set(trail)
    context,page=new_page(browser,1366,tokens["admin"],"admin")  # an Admin prepares the change; no developer is needed
    try:
        open_route(page,"/admin/settings#matrimonial-rate-list")
        expect(page.get_by_role("heading",name="Matrimonial fee",exact=True)).to_be_visible(timeout=30000)
        page.get_by_role("button",name="Membership",exact=True).click(); page.get_by_role("button",name="Add category").click()
        page.get_by_label("Name",exact=True).fill("Honorary Member"); page.get_by_label("Fee",exact=True).fill("500"); page.get_by_role("button",name="Add to list").click()
        page.get_by_role("button",name="Business packages").click(); page.get_by_label("Non-member (Rs.)").first.fill("1200")
        expect(page.get_by_text("Honorary Member: Not in the list")).to_be_visible()
        page.get_by_label("Reason",exact=True).first.fill("Synthetic admin change"); page.get_by_role("button",name="Submit for approval").first.click()
        expect(page.get_by_text("Sent for approval.")).to_be_visible(timeout=30000)
        waiting=fees(sec)["membership"]["pending"]
        assert waiting["submittedRole"]=="admin" and waiting["canApprove"] and [b["amount"] for b in waiting["business"]]==[1200,5000,20000]
        assert send(tokens["admin"],{"action":"membership_fees_approve","proposalId":waiting["id"],"baseVersion":waiting["baseVersion"]}).status==403,"an Admin alone can never set a fee"
    finally: context.close()
    context,page=new_page(browser,390)
    try:
        open_route(page,"/members?type=c_patron_in_chief")
        expect(page.locator("option",has_text="Patron-in-Chief")).to_be_attached(timeout=30000)
    finally: context.close()

def test_added_category_reaches_every_module(api,browser,tokens):
    """AEA-68 owner audit: a category added in the admin panel works in form, database, Finance, receipt, member record, exports, directory and card."""
    sec,boss,adm=tokens["finance_secretary"],tokens["super_admin"],tokens["admin"]; code,name,head="c_patron_in_chief","Patron-in-Chief","Patron-in-Chief Membership Fee"
    email="synthetic-chain@example.invalid"
    response_ok(request(api,"POST","/api/auth/email/request-otp",data={"email":email}))
    otp=json.loads((Path(os.environ["RUNNER_TEMP"])/"aea-test-otp.json").read_text())
    token=response_ok(request(api,"POST","/api/auth/email/verify-otp",data={"email":email,"code":otp["code"]}))["token"]
    files={k:upload(api,token,"member-"+k) for k in ("cnicFrontUrl","cnicBackUrl","paymentProofUrl","photoUrl")}
    body={"fullName":"Synthetic Chain","fatherName":"Synthetic Parent","cnic":"35202-9900007-1","dob":"1980-01-01","gender":"male","email":email,"phone":"03009900007","address":"Synthetic fixture address",
        "city":"Faisalabad","district":"Faisalabad","province":"Punjab","occupation":"Engineer","education":"University","paymentSenderName":"Synthetic Chain",**files}
    assert request(api,"POST","/api/members/register",token,{**body,"membershipType":"c_not_approved"}).status==400
    member=response_ok(request(api,"POST","/api/members/register",token,{**body,"membershipType":code}))
    assert sql(f"""SELECT "membershipType" FROM "Member" WHERE id='{member['id']}'""")==code
    queue=[r for r in response_ok(request(api,"GET","/api/finance/payment-submissions",sec)) if r.get("sourceRecordId")==member["id"]]
    assert [(r["category"],r["amount"],r["currency"]) for r in queue]==[(head,100000,"PKR")]
    custodian=response_ok(request(api,"POST","/api/finance/custodians",sec,{"name":"Synthetic Chain Bank","kind":"organization_account"}))
    response_ok(request(api,"PATCH","/api/finance/payment-submissions/"+queue[0]["id"]+"/review",sec,{"action":"approve","custodianId":custodian["id"]}))
    receipt=json.loads(sql(f"""SELECT json_build_object('id',id,'head',category,'amount',amount,'no',"receiptNo",'status',status) FROM "FinanceTransaction" WHERE "memberId"='{member['id']}'"""))
    assert receipt["head"]==head and receipt["amount"]==100000 and receipt["status"]=="posted" and receipt["no"]
    assert request(api,"GET","/api/finance/transactions/"+receipt["id"]+"/receipt.pdf",sec).body()[:5]==b"%PDF-"
    response_ok(request(api,"PATCH","/api/members/"+member["id"]+"/status",adm,{"status":"approved"}))
    me=response_ok(request(api,"GET","/api/members/me",token)); assert me["status"]=="approved" and me["membershipType"]==code
    report=response_ok(request(api,"POST","/api/finance/report",sec,{"report":"membership","format":"json"}))
    assert any(head in [str(c) for c in row] for s in report["sections"] for row in s["rows"]),"in the membership report"
    exported=request(api,"GET","/api/data-hub/complete-file.csv",boss).body().decode("utf-8-sig")
    line=next(r for r in csv.DictReader(io.StringIO(exported)) if "Synthetic Chain" in r.values()); assert line["Membership Category"]==name
    # A member the office adds: only an approved category, and the proof waits in Finance by itself.
    office={"fullName":"Synthetic Office Entry","fatherName":"Synthetic Parent","cnic":"35202-9900008-1","phone":"03009900008","paymentStatus":"pending","paymentProofUrl":files["paymentProofUrl"]+"?office"}
    assert request(api,"POST","/api/members/admin-create",adm,{**office,"membershipType":"anything"}).status==400
    added=response_ok(request(api,"POST","/api/members/admin-create",adm,{**office,"membershipType":code}))
    assert [(r["category"],r["amount"]) for r in response_ok(request(api,"GET","/api/finance/payment-submissions",sec)) if r.get("sourceRecordId")==added["id"]]==[(head,100000)]
    # Public website: form choice, directory filter and name, verified card.
    sql(f"""UPDATE "Member" SET "showOnWeb"=true,visibility='public' WHERE id='{member['id']}'""")
    card=api.get(BASE+"/members/verify/"+me["memberNo"]); assert card.status==200 and name in card.text() and code not in card.text()
    context,page=new_page(browser,390)
    try:
        open_route(page,"/members?type="+code)
        expect(page.get_by_text("Synthetic Chain").first).to_be_visible(timeout=30000); expect(page.locator("span",has_text=name).first).to_be_visible()
    finally: context.close()

@pytest.mark.parametrize("path",[r for r in ROUTES if r.startswith("/admin")])
def test_authenticated_admin_route(browser,tokens,path):
    context,page=new_page(browser,1366,tokens["super_admin"],"super_admin")
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    try:
        open_route(page,path)
        expect(page.locator("body")).not_to_contain_text("Admin authorization required")
        assert not errors, f"{path}: authenticated browser exception: {errors}"
    finally:
        context.close()

def test_historical_api_no_finance_and_status_idempotency(api,tokens):
    before=financial_snapshot()
    code="QA-HIST-API-002"
    p=historical_payload(code)
    p.update(cnic="00000-0000003-1",phone="03000000003")
    created=response_ok(request(api,"POST","/api/members/historical",tokens["super_admin"],p))
    member_id=created["id"]
    assert created["membershipBasis"]=="historical" and created["status"]=="approved"
    assert request(api,"POST","/api/members/historical",tokens["super_admin"],p).status==409
    reviewed=response_ok(request(api,"POST","/api/members/"+member_id+"/historical-review",tokens["super_admin"],{
       "sourceType":"original_register","sourceReference":"Synthetic original register 2","reason":"Synthetic duplicate review only","decision":"approve"}))
    assert reviewed["changed"] is False
    assert financial_snapshot()==before
    assert request(api,"PATCH","/api/members/"+member_id+"/status",tokens["super_admin"],{"status":"approved"}).status==200, "Idempotent historical approval must not require payment"
    assert financial_snapshot()==before

def test_missing_real_email_blocks_public_card(api,tokens):
    p=historical_payload("QA-HIST-EMAIL-003")
    p.update(email="",cnic="00000-0000004-1",phone="03000000004")
    created=response_ok(request(api,"POST","/api/members/historical",tokens["super_admin"],p))
    front=upload(api,tokens["super_admin"],"member-cnicFrontUrl")
    back=upload(api,tokens["super_admin"],"member-cnicBackUrl")
    response_ok(request(api,"PATCH","/api/members/"+created["id"],tokens["super_admin"],
        {"cnicFrontUrl":front,"cnicBackUrl":back,"showOnWeb":True,"visibility":"public"}))
    assert api.get(BASE+"/members/verify/QA-HIST-EMAIL-003").status==404, "Synthetic placeholder email must not satisfy real-email completeness"

def test_approved_archived_member_not_assignable(api,tokens):
    p=historical_payload("QA-HIST-ARCHIVE-004")
    p.update(cnic="00000-0000005-1",phone="03000000005")
    member=response_ok(request(api,"POST","/api/members/historical",tokens["super_admin"],p))
    unit=response_ok(request(api,"POST","/api/governance/units",tokens["admin"],{"name":"Synthetic archive-test unit","type":"committee"}))
    title="Synthetic archive-test role"
    response_ok(request(api,"POST","/api/governance/roles",tokens["super_admin"],{"designation":title,"displayOrder":2}))
    response_ok(request(api,"DELETE","/api/members/"+member["id"],tokens["super_admin"],{"reason":"Synthetic archive regression only"}))
    result=request(api,"POST","/api/governance/assignments",tokens["admin"],{"memberId":member["id"],"organizationId":unit["id"],"role":title})
    assert result.status in (400,409), "An archived member cannot receive an active role"

# --- Added with the I68-01/03/04/05/06 and WhatsApp fixes. The audit's own assertions above are unchanged. ---

def test_historical_restore_needs_super_admin_and_reason(api,tokens):
    p=historical_payload("QA-HIST-RESTORE-005")
    p.update(cnic="00000-0000006-1",phone="03000000006")
    member_id=response_ok(request(api,"POST","/api/members/historical",tokens["super_admin"],p))["id"]
    path="/api/members/"+member_id+"/status"
    before=financial_snapshot(); revenue=sql('SELECT count(*) FROM "RevenueRecord"')
    approved_at=sql(f"SELECT \"approvedAt\" FROM \"Member\" WHERE id='{member_id}'")
    response_ok(request(api,"PATCH",path,tokens["super_admin"],{"status":"suspended"}))
    assert request(api,"PATCH",path,tokens["admin"],{"status":"approved","statusReason":"Synthetic restore reason"}).status==403
    assert request(api,"PATCH",path,tokens["super_admin"],{"status":"approved"}).status==400
    response_ok(request(api,"PATCH",path,tokens["super_admin"],{"status":"approved","statusReason":"Synthetic restore reason"}))
    assert sql(f"SELECT status||'|'||\"membershipBasis\"||'|'||\"paymentStatus\" FROM \"Member\" WHERE id='{member_id}'")=="approved|historical|pending"
    assert sql(f"SELECT \"approvedAt\" FROM \"Member\" WHERE id='{member_id}'")==approved_at
    assert sql(f"SELECT reason FROM \"MemberAuditLog\" WHERE \"memberId\"='{member_id}' AND action='status_approved'")=="Synthetic restore reason"
    assert financial_snapshot()==before and sql('SELECT count(*) FROM "RevenueRecord"')==revenue
    # Expiry is a renewal, so the historical basis alone must not reopen it.
    response_ok(request(api,"PATCH",path,tokens["super_admin"],{"status":"expired"}))
    assert request(api,"PATCH",path,tokens["super_admin"],{"status":"approved","statusReason":"Synthetic restore reason"}).status==400

def test_archived_member_post_cannot_be_edited_active_or_restored(api,tokens):
    p=historical_payload("QA-HIST-POST-006")
    p.update(cnic="00000-0000007-1",phone="03000000007")
    member_id=response_ok(request(api,"POST","/api/members/historical",tokens["super_admin"],p))["id"]
    unit=response_ok(request(api,"POST","/api/governance/units",tokens["admin"],{"name":"Synthetic restore-test unit","type":"committee"}))
    title="Synthetic restore-test role"
    response_ok(request(api,"POST","/api/governance/roles",tokens["super_admin"],{"designation":title,"displayOrder":3}))
    body={"memberId":member_id,"organizationId":unit["id"],"role":title}
    post=response_ok(request(api,"POST","/api/governance/assignments",tokens["admin"],body))
    assert sql(f"SELECT count(*) FROM \"GovernanceAuditLog\" WHERE \"recordId\"='{post['id']}' AND action='assignment_created'")=="1"
    path="/api/governance/assignments/"+post["id"]
    response_ok(request(api,"DELETE",path,tokens["admin"],{}))
    response_ok(request(api,"DELETE","/api/members/"+member_id,tokens["super_admin"],{"reason":"Synthetic archive regression only"}))
    assert request(api,"POST",path+"/restore",tokens["admin"],{}).status==400
    assert request(api,"PUT",path,tokens["admin"],{**body,"isActive":True}).status==400
    assert sql(f"SELECT \"isActive\" FROM \"OrganizationAssignment\" WHERE id='{post['id']}'")=="f"

def test_governance_change_is_not_saved_when_audit_fails(api,tokens):
    unit=response_ok(request(api,"POST","/api/governance/units",tokens["admin"],{"name":"Synthetic audit-failure unit","type":"committee"}))
    sql("""CREATE FUNCTION qa_refuse_audit() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''qa audit failure''; END';
      CREATE TRIGGER qa_refuse_audit BEFORE INSERT ON "GovernanceAuditLog" FOR EACH ROW EXECUTE FUNCTION qa_refuse_audit()""")
    try:
        assert request(api,"DELETE","/api/governance/units/"+unit["id"],tokens["admin"],{}).status>=500
        assert request(api,"POST","/api/governance/units",tokens["admin"],{"name":"Synthetic unsaved unit","type":"committee"}).status>=500
        assert request(api,"POST","/api/governance/roles",tokens["super_admin"],{"designation":"Synthetic unsaved role","displayOrder":4}).status>=500
    finally:
        sql('DROP TRIGGER qa_refuse_audit ON "GovernanceAuditLog"; DROP FUNCTION qa_refuse_audit()')
    assert sql(f"SELECT \"isActive\" FROM \"OrganizationUnit\" WHERE id='{unit['id']}'")=="t"
    assert sql("SELECT count(*) FROM \"OrganizationUnit\" WHERE name='Synthetic unsaved unit'")=="0"
    assert sql("SELECT count(*) FROM \"GovernanceRoleMaster\" WHERE designation='Synthetic unsaved role'")=="0"

def test_public_leadership_reads_do_not_write(api):
    count='SELECT (SELECT count(*) FROM "LeadershipProfile")||\'|\'||(SELECT count(*) FROM "LeadershipMessage")'
    assert sql(count)=="0|0"
    assert response_ok(request(api,"GET","/api/leadership/profiles"))==[]
    assert response_ok(request(api,"GET","/api/leadership/messages"))==[]
    assert sql(count)=="0|0"

def test_member_whatsapp_opens_direct_chat(browser,api,tokens):
    p=historical_payload("QA-HIST-WA-007")
    p.update(cnic="00000-0000008-1",phone="0300-0000008")
    response_ok(request(api,"POST","/api/members/historical",tokens["super_admin"],p))
    ctx,page=new_page(browser,1366,tokens["super_admin"],"super_admin")
    try:
        open_route(page,"/admin/members")
        row=page.get_by_role("row").filter(has_text="QA-HIST-WA-007")
        row.get_by_role("button",name="WhatsApp",exact=True).click()
        dialog=page.get_by_role("dialog")
        expect(dialog.get_by_text("Will open +923000000008")).to_be_visible(timeout=15000)
        app=dialog.get_by_role("link",name="Open WhatsApp app").get_attribute("href")
        web=dialog.get_by_role("link",name="Open WhatsApp Web").get_attribute("href")
        assert app.startswith("whatsapp://send?phone=923000000008&text=")
        assert web.startswith("https://web.whatsapp.com/send?phone=923000000008&text=")
        expect(dialog.get_by_role("button",name="Fee notice")).to_have_count(0)
        expect(dialog.get_by_role("button",name="Copy number")).to_be_visible()
        dialog.get_by_label("WhatsApp number").fill("0300")
        expect(dialog.get_by_role("link",name="Open WhatsApp app")).to_have_count(0)
    finally:
        ctx.close()

def test_restore_dialog_requires_written_reason(browser,api,tokens):
    p=historical_payload("QA-HIST-REASON-008")
    p.update(cnic="00000-0000009-1",phone="03000000009")
    member_id=response_ok(request(api,"POST","/api/members/historical",tokens["super_admin"],p))["id"]
    response_ok(request(api,"PATCH","/api/members/"+member_id+"/status",tokens["super_admin"],{"status":"suspended"}))
    status=f"SELECT status FROM \"Member\" WHERE id='{member_id}'"
    ctx,page=new_page(browser,1366,tokens["super_admin"],"super_admin")
    try:
        open_route(page,"/admin/members")
        row=page.get_by_role("row").filter(has_text="QA-HIST-REASON-008")
        row.get_by_role("button",name="Reactivate",exact=True).click()
        dialog=page.get_by_role("dialog")
        dialog.get_by_role("button",name="Restore member").click()
        expect(dialog.locator("#restore-reason")).to_have_attribute("aria-invalid","true")
        dialog.get_by_role("button",name="Cancel").click()
        expect(dialog).to_have_count(0)
        assert sql(status)=="suspended"
        row.get_by_role("button",name="Reactivate",exact=True).click()
        dialog.locator("#restore-reason").fill("Synthetic written restore reason")
        with page.expect_response(lambda r:r.request.method=="PATCH" and member_id in r.url,timeout=20000) as saved:
            dialog.get_by_role("button",name="Restore member").click()
        assert saved.value.status==200
        assert sql(status)=="approved"
        assert sql(f"SELECT reason FROM \"MemberAuditLog\" WHERE \"memberId\"='{member_id}' AND action='status_approved'")=="Synthetic written restore reason"
    finally:
        ctx.close()

def test_new_message_is_saved_and_office_is_emailed(api):
    response_ok(request(api,"POST","/api/messages",data={"type":"contact","name":"Synthetic <b>Sender</b>","email":"sender@example.invalid","phone":"03000000010","message":"Synthetic message body"}))
    log=(Path(os.environ["RUNNER_TEMP"])/"aea-test-office-mail.txt").read_text()
    assert log.count("office@example.invalid|New website message · Synthetic <b>Sender</b>")==1
    assert sql("SELECT status FROM \"Message\" WHERE email='sender@example.invalid'")=="unread"

def test_birthday_card_master_file_and_how_people_heard(browser,api,tokens):
    """GOV-03/05/09/14: birthday card and list, the question on the forms with its report, boy or girl, and the master files."""
    boss=tokens["super_admin"]; heard=lambda: {(h["form"],h["answer"]):h["people"] for h in response_ok(request(api,"GET","/api/visits?days=7",boss))["heard"]}
    sql("""INSERT INTO "Member"(id,"memberNo","fullName","fatherName",cnic,dob,gender,"bloodGroup",email,phone,whatsapp,address,city,district,province,occupation,education,"membershipType","memberCell",status,"approvedAt","customFields","createdAt","updatedAt")
      SELECT 'syn-birthday-'||n,'SYN-BDAY-'||n,'Synthetic Birthday '||n,'=Father','35202-111222'||n||'-1',to_char((now() AT TIME ZONE 'Asia/Karachi')::date+(n-1)*2,'"1980"-MM-DD'),'male','O+','synthetic-bday'||n||'@example.invalid','0300000088'||n,'0300000088'||n,'Road','Faisalabad','Faisalabad','Punjab','Other','Other','life','main','approved',now(),jsonb_build_object('announceBirthday',n=1),now(),now() FROM generate_series(1,2) n""")
    sql("""INSERT INTO "MemberChild"(id,"memberId","fullName",gender,"createdAt","updatedAt") VALUES ('syn-child-1','syn-birthday-1','Synthetic Child One','female',now(),now())""")
    try:
        feed=response_ok(request(api,"GET","/api/data-hub/public/announcements")); assert "SYN-BDAY-1" in [b["memberNo"] for b in feed["birthdays"]] and "SYN-BDAY-2" not in json.dumps(feed)
        assert request(api,"GET","/api/data-hub/cards-today").status==401
        listed={b["memberNo"]:b for b in response_ok(request(api,"GET","/api/data-hub/cards-today",boss))["birthdays"]}
        assert (listed["SYN-BDAY-1"]["inDays"],listed["SYN-BDAY-2"]["inDays"])==(0,2) and "1980" not in json.dumps(listed) and "md" not in listed["SYN-BDAY-1"]
        for path in ("complete-file.csv","accounts-file.csv"): assert request(api,"GET","/api/data-hub/"+path,tokens["welfare_manager"]).status==403 and request(api,"GET","/api/data-hub/"+path).status==401
        before=heard(); context,page=new_page(browser,390); errors=[]; page.on("pageerror",lambda e:errors.append(str(e)))
        open_route(page,"/"); today=page.get_by_role("dialog",name="Today at Anjuman-e-Araian"); expect(today.get_by_text("Synthetic Birthday 1")).to_be_visible(timeout=15000); page.keyboard.press("Escape"); expect(today).to_have_count(0); open_route(page,"/contact"); form=page.locator(".contact-form"); form.locator("input").nth(0).fill("Synthetic Visitor"); form.locator("input[type=email]").fill("synthetic-visitor@example.invalid"); form.locator("textarea").fill("Synthetic question about heard")
        page.get_by_label("How did you hear about the Anjuman").select_option("Facebook"); page.get_by_role("button",name="Send Message").click(); expect(page.get_by_text("Message Sent!")).to_be_visible(timeout=15000)
        assert page.evaluate("document.documentElement.scrollWidth")<=390; context.close()
        response_ok(request(api,"POST","/api/messages",data={"type":"contact","name":"Synthetic Quiet","email":"synthetic-quiet@example.invalid","message":"No answer given"}))
        after=heard(); assert after[("Contact","Facebook")]==before.get(("Contact","Facebook"),0)+1 and after[("Contact","Not answered")]==before.get(("Contact","Not answered"),0)+1
        for width in (390,1366):
            context,page=new_page(browser,width,boss,"super_admin"); page.on("pageerror",lambda e:errors.append(str(e))); open_route(page,"/admin")
            row=page.locator("section",has=page.get_by_role("heading",name="Birthdays and cards")).first; expect(row.get_by_text("Synthetic Birthday 1")).to_be_visible(timeout=15000); expect(row).to_contain_text("has not agreed to a public greeting")
            row.get_by_role("button",name="Make card").first.click(); expect(row.get_by_role("img",name="Card: Birthday Synthetic Birthday 1")).to_be_visible(timeout=15000)
            with page.expect_download() as got: row.get_by_role("button",name="Save card").click()
            assert got.value.suggested_filename=="Birthday-Synthetic-Birthday-1.jpg" and Path(got.value.path()).stat().st_size>40000
            expect(page.get_by_role("heading",name="How people heard about us")).to_be_visible(timeout=15000)
            for title in ("All members","All accounts"):
                with page.expect_download() as got: page.get_by_role("button",name="Download: "+title).click()
                text=Path(got.value.path()).read_text(encoding="utf-8-sig"); assert text.startswith('"Member No","Form No"')
                if title=="All members": assert "Synthetic Child One | Girl" in text and '"How they heard about us"' in text and "\"'=Father\"" in text
            assert page.evaluate("document.documentElement.scrollWidth")<=width; context.close()
        assert not errors,errors
    finally: sql("""UPDATE "Member" SET dob='' WHERE id LIKE 'syn-birthday-%'""")  # member records are never deleted


def test_member_abroad_opens_the_chapter_of_the_country(browser,api,tokens):
    """GOV-03/09/14: country on the membership form, the country's own list with its flag, and the contact person on the contact page."""
    boss=tokens["super_admin"]; token=candidate_session(api,"synthetic-canada@example.invalid"); countries=lambda: {c["country"]:c for c in response_ok(request(api,"GET","/api/overseas/countries"))["countries"]}
    body={"fullName":"Synthetic Canada","fatherName":"Synthetic Parent","cnic":"00000-0000077-1","dob":"1980-01-01","gender":"male","email":"synthetic-canada@example.invalid","phone":"+14165550100","address":"Synthetic Street 1","city":"Toronto","province":"","country":"Canada",
       "occupation":"Engineer","education":"University","membershipType":"overseas",**{k:upload(api,token,"member-"+k) for k in ("photoUrl","cnicFrontUrl","cnicBackUrl","paymentProofUrl")}}
    assert request(api,"POST","/api/members/register",token,{**body,"country":"Atlantis"}).status==400
    for wrong in ({"membershipType":"life"},{"country":"Pakistan","province":"Punjab"}): assert request(api,"POST","/api/members/register",token,{**body,**wrong}).status==400,wrong
    member=response_ok(request(api,"POST","/api/members/register",token,body)); assert member["country"]=="Canada" and "Canada" not in countries(),"only approved members open a country"
    sql(f"""UPDATE "Member" SET status='approved',"approvedAt"=now(),"showOnWeb"=false WHERE id='{member["id"]}'""")
    row=countries()["Canada"]; assert (row["code"],row["members"],row["people"],row["chapters"])==("ca",1,[],[]),"a private member is counted and not named"
    sql(f"""UPDATE "Member" SET "showOnWeb"=true WHERE id='{member["id"]}'"""); person=countries()["Canada"]["people"][0]; assert set(person)=={"name","city","memberNo","photo","post"}
    chapter=response_ok(request(api,"POST","/api/overseas",boss,{"country":"Saudi Arabia ","city":"Al Jubail","coordinator":"Synthetic Coordinator","phone":"+966 53 000 0000","members":40}))
    try:
        saudi=countries()["Saudi Arabia"]; assert saudi["members"]>=40 and saudi["chapters"][0]["coordinator"]=="Synthetic Coordinator"
        errors=[]
        for width in (390,1366):
            context,page=new_page(browser,width); page.on("pageerror",lambda e:errors.append(str(e)))
            open_route(page,"/overseas"); expect(page.get_by_role("img",name="Flag of Canada")).to_be_visible(timeout=15000); expect(page.locator("#ca")).to_contain_text("Synthetic Canada"); expect(page.locator("#ca")).to_contain_text("This chapter is new")
            open_route(page,"/contact"); box=page.locator("#overseas"); expect(box).to_contain_text("Synthetic Coordinator",timeout=15000); expect(box).not_to_contain_text("Canada"); assert page.evaluate("document.documentElement.scrollWidth")<=width; context.close()
        context,page=new_page(browser,390,boss,"super_admin"); page.on("pageerror",lambda e:errors.append(str(e))); open_route(page,"/admin/settings?part=overseas")
        expect(page.get_by_text("New countries without a contact person")).to_be_visible(timeout=15000); page.get_by_role("button",name="Add contact person").first.click(); expect(page.get_by_role("combobox",name="Country")).to_have_value("ca"); context.close()
        fresh=candidate_session(api,"synthetic-abroad-form@example.invalid"); context,page=new_page(browser,390); page.on("pageerror",lambda e:errors.append(str(e))); context.add_init_script("localStorage.setItem('araian_member_token',"+json.dumps(fresh)+");localStorage.setItem('araian_verified_email','synthetic-abroad-form@example.invalid')")
        # The saved form comes first: an open page would save its own first step over it.
        response_ok(request(api,"PUT","/api/forms/membership",fresh,{"data":{"form":{**{k:body[k] for k in ("fullName","fatherName","cnic","dob")},"email":"synthetic-abroad-form@example.invalid","phone":"+14165550101","address":"Synthetic Street 2"}},"currentStep":1,"status":"incomplete"})); open_route(page,"/member/register")
        page.get_by_role("combobox",name="Country where you live").select_option("Canada",timeout=15000); expect(page.get_by_text("overseas list of Canada")).to_be_visible(); page.locator("#province-cities").locator("xpath=preceding-sibling::input").fill("Toronto")
        for _ in range(2): page.get_by_role("button",name="Next").click()
        expect(page.locator(".mem-grid")).to_contain_text("Overseas",timeout=15000); expect(page.locator(".mem-grid")).not_to_contain_text("Rs."); assert page.evaluate("document.documentElement.scrollWidth")<=390; context.close(); assert not errors,errors
    finally: response_ok(request(api,"DELETE","/api/overseas/"+chapter["id"],boss)); sql(f"""UPDATE "Member" SET "showOnWeb"=false WHERE id='{member["id"]}'""")


def google_page(browser,width,session,**kw):
    """A page on which Google has just confirmed this person. Google itself is never called."""
    context,page=new_page(browser,width,**kw)
    context.route("**/api/__proxy__auth__google__config",lambda r:r.fulfill(json={"clientId":"1-test.apps.googleusercontent.com"}))
    context.route("https://accounts.google.com/gsi/client",lambda r:r.fulfill(content_type="text/javascript",body="window.google={accounts:{id:{initialize(o){this.o=o},renderButton(b){const x=document.createElement('button');x.type='button';x.textContent='Continue with Google';x.onclick=()=>this.o.callback({credential:'test'});b.append(x)}}}}"))
    context.route(re.compile("/api/(__proxy__auth__google|auth/google)$"),lambda r:r.fulfill(json=session))
    return context,page

def test_overseas_form_dollar_fee_and_google_sign_in(browser,api,tokens):
    """GOV-03/04/09/14: from the overseas page to the form, the fee in dollars with the rupees of the day, and what Google sign-in opens for each person."""
    boss=tokens["super_admin"]; rate=lambda q="":response_ok(request(api,"GET","/api/dollar-rate"+q))["rate"]; errors=[]
    assert rate() is None and request(api,"GET","/api/dollar-rate?day=x").status==400
    for who,want in ((None,(401,)),(tokens["welfare_manager"],(403,)),(boss,(400,))): assert request(api,"PUT","/api/dollar-rate",who,{"rate":3}).status in want
    assert response_ok(request(api,"PUT","/api/dollar-rate",tokens["finance_secretary"],{"rate":278.05}))["rate"]["byOffice"] is True and rate()["rate"]==278.05 and rate("?day="+rate()["day"])["rate"]==278.05
    email="synthetic-google@example.invalid"; token=candidate_session(api,email); session={"token":token,"user":{"id":"x","email":email,"name":"Synthetic Google"},"member":None}
    for width in (1366,390):
        context,page=google_page(browser,width,session); page.on("pageerror",lambda e:errors.append(str(e))); open_route(page,"/overseas")
        page.get_by_role("combobox",name=re.compile("Country where you live")).select_option("Canada",timeout=15000); expect(page.locator(".join-overseas")).to_contain_text("$100"); page.get_by_role("button",name="Open the membership form").click()
        page.get_by_role("button",name="Continue with Google").click(timeout=15000)
        expect(page.get_by_text("Overseas membership, Canada.")).to_be_visible(timeout=15000); assert "country=" not in page.url
        saved=lambda:(response_ok(request(api,"GET","/api/forms/membership",token)).get("data") or {}).get("form",{}); page.wait_for_timeout(3500); assert (saved().get("country"),saved().get("email"))==("Canada",email); assert page.evaluate("document.documentElement.scrollWidth")<=width
        context.close()
    fields={"fullName":"Synthetic Google","fatherName":"Synthetic Parent","cnic":"00000-0000079-1","dob":"1980-01-01","gender":"male","email":email,"phone":"+14165550102","address":"Synthetic Street 1","city":"Toronto","district":"Toronto","province":"Ontario","country":"Canada","occupation":"Engineer","education":"University","membershipType":"overseas"}
    response_ok(request(api,"PUT","/api/forms/membership",token,{"data":{"form":fields},"currentStep":3,"completionPercentage":60}))
    context,page=google_page(browser,390,session); page.on("pageerror",lambda e:errors.append(str(e))); page.add_init_script("localStorage.setItem('araian_member_token',"+json.dumps(token)+")"); open_route(page,"/member/register")
    expect(page.locator(".mem-grid")).to_contain_text("Rs. 27,805 today",timeout=15000); expect(page.get_by_text("Your fee: $100 = Rs. 27,805")).to_be_visible(); assert page.evaluate("document.documentElement.scrollWidth")<=390; context.close()
    member=response_ok(request(api,"POST","/api/members/register",token,{**fields,"paymentSenderName":"Synthetic Google",**{k:upload(api,token,"member-"+k) for k in ("photoUrl","cnicFrontUrl","cnicBackUrl","paymentProofUrl")}}))
    row=[r for r in response_ok(request(api,"GET","/api/finance/payment-submissions",tokens["finance_secretary"])) if r["sourceRecordId"]==member["id"]][0]
    assert (float(row["amount"]),row["currency"])==(100,"USD") and "$100 at Rs. 278.05 for one dollar" in row["description"] and "= Rs. 27,805." in row["description"]
    # The office sees the rupees of that day already written, and the rupee book gets rupees.
    context,page=new_page(browser,1366,boss,"super_admin"); page.on("pageerror",lambda e:errors.append(str(e))); asked=[]
    def answer(d): asked.append((d.message,d.default_value)); d.accept(d.default_value) if d.type=="prompt" else d.accept()
    page.on("dialog",answer); open_route(page,"/admin/finance#finance-queue"); page.get_by_text("Synthetic Google").first.click(timeout=20000); page.get_by_role("button",name="Approve payment").first.click(timeout=15000); expect(page.get_by_text("Payment verified.")).to_be_visible(timeout=15000)
    assert [v for t,v in asked if "one dollar was Rs. 278.05" in t]==["27805"],asked; assert float(sql(f"""SELECT amount FROM "FinanceTransaction" WHERE "partyName"='Synthetic Google'"""))==27805; context.close()
    # A person whose form is waiting, then the same person after approval.
    for status in ("pending","approved"):
        sql(f"""UPDATE "Member" SET status='{status}' WHERE id='{member["id"]}'"""); me=response_ok(request(api,"GET","/api/members/me",token)); context,page=google_page(browser,390,{**session,"member":me}); page.on("pageerror",lambda e:errors.append(str(e)))
        open_route(page,"/member/login"); page.get_by_role("button",name="Continue with Google").click(timeout=15000); page.wait_for_url("**/member/portal",timeout=15000); expect(page.locator("main")).to_contain_text("Synthetic Google",timeout=15000); context.close()
    # The business form keeps what is written when the person signs in half-way.
    other=candidate_session(api,"synthetic-google-shop@example.invalid"); context,page=google_page(browser,390,{"token":other,"user":{"id":"y","email":"synthetic-google-shop@example.invalid"},"member":None}); page.on("pageerror",lambda e:errors.append(str(e)))
    open_route(page,"/business/submit"); name=page.locator("input[autocomplete=organization]"); name.fill("Synthetic Half Shop",timeout=15000); page.get_by_text("Sign in first (optional)").click(); page.get_by_role("button",name="Continue with Google").click(timeout=15000)
    expect(page.get_by_text("Sign in first (optional)")).to_have_count(0,timeout=15000); expect(name).to_have_value("Synthetic Half Shop",timeout=15000); expect(page.locator("input[autocomplete=email]")).to_have_value("synthetic-google-shop@example.invalid"); context.close()
    context,page=new_page(browser,1366,boss,"super_admin"); page.on("pageerror",lambda e:errors.append(str(e))); open_route(page,"/admin/settings?part=fees"); expect(page.get_by_text("Dollar rate for overseas fees")).to_be_visible(timeout=20000); expect(page.locator("body")).to_contain_text("1 dollar = Rs. 278.05"); context.close()
    sql(f"""UPDATE "Member" SET "showOnWeb"=false,dob='' WHERE id='{member["id"]}'"""); assert errors==[]


def test_free_package_own_listing_and_logo_pages(browser,api,tokens):
    """GOV-03/04/09/14: 0 is a free package from Admin to approval; the owner sees and changes the own listing; logos stand only on the chosen pages."""
    boss,sec=tokens["super_admin"],tokens["finance_secretary"]; errors=[]; response_ok(request(api,"GET","/api/settings")); state=response_ok(request(api,"GET","/api/fees",boss))["membership"]
    tier=lambda t:{k:t[k] for k in ("type","name","description","eligibility","amount","currency","frequency","months","onForm","active")}; shop=lambda b,**x:{**{k:b[k] for k in ("key","name","amount","memberAmount","benefits","featured","homepage","active")},**x}
    def prices(member,other):
        now=response_ok(request(api,"GET","/api/fees",boss))["membership"]; w=response_ok(request(api,"POST","/api/fees",boss,{"action":"membership_fees_propose","tiers":[tier(t) for t in now["tiers"]],"executiveFee":now["executiveFee"],"business":[shop(b,**({"memberAmount":member,"amount":other} if b["key"]=="basic" else {})) for b in now["business"]],"reason":"Synthetic free package","baseVersion":now["version"]}))["membership"]["pending"]
        return response_ok(request(api,"POST","/api/fees",sec,{"action":"membership_fees_approve","proposalId":w["id"],"baseVersion":w["baseVersion"]}))["membership"]
    old=[b for b in state["business"] if b["key"]=="basic"][0]
    # The screen itself saves 0.
    context,page=new_page(browser,1366,boss,"super_admin"); page.on("pageerror",lambda e:errors.append(str(e))); open_route(page,"/admin/settings?part=fees"); page.get_by_role("tab",name="Business packages").or_(page.get_by_role("button",name="Business packages")).first.click(timeout=20000)
    page.get_by_label("Member (Rs.)",exact=False).first.fill("0"); expect(page.get_by_text("Free · مفت").first).to_be_visible(); expect(page.get_by_text("0 means free.")).to_have_count(0); context.close()
    try:
        done=prices(0,0); free=[b for b in done["business"] if b["key"]=="basic"][0]; assert (free["amount"],free["memberAmount"],free["memberPrice"])==(0,0,"Free")
        email="synthetic-own-listing@example.invalid"; token=candidate_session(api,email); mine=lambda t=token:response_ok(request(api,"GET","/api/__proxy__businesses__mine",t))["businesses"]; slips=lambda i:int(sql(f"""SELECT count(*) FROM "PaymentSubmission" WHERE "sourceRecordId"='{i}'""")); assert mine()==[]
        context,page=new_page(browser,390); page.on("pageerror",lambda e:errors.append(str(e))); context.add_init_script("localStorage.setItem('araian_member_token',"+json.dumps(token)+");localStorage.setItem('araian_verified_email',"+json.dumps(email)+")"); open_route(page,"/business/submit")
        expect(page.get_by_text("Basic Listing is free for you.")).to_be_visible(timeout=20000); expect(page.get_by_text("Payment Slip / Receipt")).to_have_count(0)
        for name,value in (("organization","Synthetic Own Shop"),("name","Synthetic Owner"),("address-level2","Faisalabad"),("tel","03001234567"),("street-address","Synthetic Road 9")): page.locator(f"form input[autocomplete={name}]").fill(value)
        page.get_by_placeholder("What does your business do?").fill("Synthetic work"); page.locator("form select").first.select_option(index=1); page.get_by_role("button",name="Submit Business for Review").click(); expect(page.get_by_text("Free, nothing to pay")).to_be_visible(timeout=20000)
        b=mine()[0]; assert (b["status"],b["paymentStatus"],b["free"])==("pending","not_required",True) and slips(b["id"])==0
        # The owner finds it again, with its state, and corrects it.
        open_route(page,"/business/submit"); expect(page.get_by_text("Your business is already here")).to_be_visible(timeout=20000); page.get_by_role("link",name="Open and edit").click(); expect(page.get_by_text("Waiting for office approval")).to_be_visible(timeout=20000)
        page.get_by_role("button",name="Edit · تبدیلی کریں").click(); page.get_by_label("City").fill("Lahore"); page.get_by_role("button",name="Save and send to the office").click(); expect(page.get_by_text("Saved. The office will look at it.")).to_be_visible(timeout=20000); assert mine()[0]["city"]=="Lahore" and page.evaluate("document.documentElement.scrollWidth")<=390
        put=lambda i,v,t=token:request(api,"PUT","/api/__proxy__businesses__mine__"+i,t,v)
        assert put(b["id"],{"sponsorshipPackage":"vip"}).status==400,"a paid package needs a slip"; assert put(b["id"],{"status":"approved"}).status in (200,400) and mine()[0]["status"]=="pending"
        other=candidate_session(api,"synthetic-other-owner@example.invalid"); assert put(b["id"],{"city":"Karachi"},other).status==404 and put(b["id"],{"city":"Karachi"},None).status==401 and mine(other)==[]
        # The office approves without a slip; a later price does not ask this owner again.
        prices(500,1000); ok=request(api,"PATCH","/api/__proxy__businesses__"+b["id"]+"__status",boss,{"status":"approved","paymentStatus":"received"}); assert response_ok(ok)["paymentStatus"]=="not_required" and slips(b["id"])==0
        assert put(b["id"],{"businessName":"Another Name"}).status==409 and response_ok(put(b["id"],{"phone":"03007654321","description":"New synthetic text"}))["status"]=="approved"
        listed=[x for x in response_ok(request(api,"GET","/api/businesses?limit=100",boss))["businesses"] if x["id"]==b["id"]][0]; assert listed["ownerChangedAt"] and listed["phone"]=="03007654321"
        paid=response_ok(request(api,"POST","/api/__proxy__businesses__submit",token,{"businessName":"Synthetic Paid Shop","ownerName":"Synthetic Owner","category":"Other trade","city":"Faisalabad","address":"Synthetic Road 1","phone":"03001234567","sponsorshipPackage":"vip","paymentProofUrl":"/uploads/synthetic-proof.png"})); assert slips(paid["id"])==1 and request(api,"PATCH","/api/__proxy__businesses__"+paid["id"]+"__status",boss,{"status":"approved","paymentStatus":"not_required"}).status==409
        w={x["key"]:x for x in response_ok(request(api,"GET","/api/__proxy__finance__overview",sec))["waiting"]}; assert list(w)==["matrimonial","business","membership","overseas","other"] and w["business"]["slips"]["count"]>=1
        open_route(page,"/business/my-shop"); expect(page.get_by_text("On the website · ویب سائٹ پر ہے")).to_be_visible(timeout=20000); wide=page.evaluate("[...document.querySelectorAll('.aea-self *')].filter(x=>x.getBoundingClientRect().right>391&&x.getBoundingClientRect().width>0).map(x=>x.tagName+'.'+String(x.className?.baseVal??x.className).slice(0,60)+' '+Math.round(x.getBoundingClientRect().left)+'-'+Math.round(x.getBoundingClientRect().right)+' '+(x.textContent||'').slice(0,40))"); assert not wide,wide
        context.close()
        # Finance: waiting work first, then only the slips of that part.
        context,page=new_page(browser,1366,boss,"super_admin"); page.on("pageerror",lambda e:errors.append(str(e))); open_route(page,"/admin/finance"); card=page.get_by_role("article",name="Business"); expect(card).to_contain_text("to approve",timeout=20000); card.get_by_role("button",name="Check and approve").click(); expect(page.get_by_role("button",name="Synthetic Paid Shop")).to_be_visible(timeout=20000); expect(page.get_by_role("heading",name="Payment approval")).to_be_visible()
        page.get_by_role("group",name="Part of the Anjuman").get_by_role("button",name=re.compile("^Matrimonial")).click(); expect(page.get_by_role("button",name="Synthetic Paid Shop")).to_have_count(0); page.get_by_role("button",name=re.compile("^Reports and charts")).click(); expect(page.get_by_text("Receipts and payments by month")).to_be_visible(timeout=15000)
        # Logos: a page shows them only after the office ticks it.
        sql(f"""UPDATE "Business" SET status='approved' WHERE id='{paid["id"]}'"""); guest_context,guest=new_page(browser,390); guest.on("pageerror",lambda e:errors.append(str(e))); logos=guest.get_by_role("heading",name="Our sponsors"); open_route(guest,"/contact"); expect(guest.get_by_role("heading",name="Send a Message")).to_be_visible(timeout=15000); guest.wait_for_timeout(1500); expect(logos).to_have_count(0)
        open_route(page,"/admin/settings?part=parts"); page.locator("#logo-pages").get_by_label("Contact Us").check(timeout=20000); expect(page.get_by_text("Saved. The website shows it now.")).to_be_visible(timeout=15000); open_route(guest,"/contact"); expect(logos).to_be_visible(timeout=15000); assert guest.evaluate("document.documentElement.scrollWidth")<=390
        guest_context.close(); context.close()
    finally:
        prices(old["memberAmount"],old["amount"]); request(api,"PUT","/api/site-parts",boss,{"key":"logos_contact","open":False}); sql("""UPDATE "Business" SET status='rejected' WHERE "businessName" IN ('Synthetic Own Shop','Synthetic Paid Shop')""")
    assert errors==[],errors


def test_own_rishta_file_and_interested_families(browser,api,tokens):
    """GOV-03/06/09: the portal shows the own file and the families; a family that only saved the file stays unnamed."""
    girl,boy=candidate_session(api,"synthetic-families-girl@example.invalid"),candidate_session(api,"synthetic-families-boy@example.invalid"); errors=[]
    form=lambda name,gender:{"name":name,"gender":gender,"age":"26","city":"Lahore","maritalStatus":"Never Married","education":"MBA","profession":"Teacher","contact":"03000000070","relationToCandidate":"Self","candidateConsent":True,"profileData":{"declaration":{"timing":"later","fee":15000,"truth":True,"obligation":True,"affidavit":{"version":"AEA-HALF-3","signerName":name,"relation":"Self","accepted":True}}},"privacyData":{"photoVisibility":"mutual_interest","contactVisibility":"mutual_interest","broadLocation":True}}
    her,him=response_ok(request(api,"POST","/api/matrimonial/submit",girl,form("Synthetic Families Girl","female"))),response_ok(request(api,"POST","/api/matrimonial/submit",boy,form("Synthetic Families Boy","male")))
    sql(f"""UPDATE "Matrimonial" SET status='approved',"verificationStatus"='identity_checked',"showOnPortal"=true WHERE id IN ('{her["id"]}','{him["id"]}')""")
    response_ok(request(api,"PUT","/api/__proxy__matrimonial__saved",boy,{"codes":[her["profileCode"]]})); saved=lambda t:response_ok(request(api,"GET","/api/__proxy__matrimonial__saved",t)); assert saved(girl)=={"codes":[],"savedBy":{her["profileCode"]:1}} and saved(boy)=={"codes":[her["profileCode"]],"savedBy":{}}
    ask=response_ok(request(api,"POST","/api/matrimonial/match-requests",boy,{"requesterProfileId":him["id"],"targetProfileCode":her["profileCode"]}))
    context,page=new_page(browser,390); page.on("pageerror",lambda e:errors.append(str(e))); context.add_init_script("localStorage.setItem('araian_member_token',"+json.dumps(girl)+")"); open_route(page,"/matrimonial"); box=page.get_by_role("region",name="Interested families")
    expect(box).to_contain_text("1 family has saved your file",timeout=30000); expect(box).to_contain_text("Wants your answer"); expect(box).to_contain_text(him["profileCode"]); expect(box).not_to_contain_text("Synthetic Families Boy"); expect(page.get_by_role("article",name="File of Synthetic Families Girl")).to_be_visible(); assert page.evaluate("document.documentElement.scrollWidth")<=390
    response_ok(request(api,"PATCH","/api/__proxy__matrimonial__match-requests__"+(ask.get("id") or ask["request"]["id"])+"__respond",girl,{"decision":"accept"})); open_route(page,"/matrimonial"); expect(box).to_contain_text("Both said yes",timeout=30000); expect(box).to_contain_text("Synthetic Families Boy"); context.close()
    sql(f"""UPDATE "Matrimonial" SET "showOnPortal"=false WHERE id IN ('{her["id"]}','{him["id"]}')"""); assert errors==[],errors


def test_public_services_directory_loads(api):
    assert response_ok(request(api,"GET","/api/service-listings/published"))["listings"]==[]

def picture():
    # A real 40x40 PNG: the browser decodes and resizes photos before upload, so a stub is not enough.
    import struct,zlib
    chunk=lambda t,d:struct.pack(">I",len(d))+t+d+struct.pack(">I",zlib.crc32(t+d))
    return b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",40,40,8,2,0,0,0))+chunk(b"IDAT",zlib.compress((b"\0"+b"\xb4"*120)*40))+chunk(b"IEND",b"")

def candidate_session(api,email):
    response_ok(request(api,"POST","/api/auth/email/request-otp",data={"email":email}))
    otp=json.loads((Path(os.environ["RUNNER_TEMP"])/"aea-test-otp.json").read_text())
    return response_ok(request(api,"POST","/api/auth/email/verify-otp",data={"email":email,"code":otp["code"]}))["token"]

def test_candidate_form_saves_with_pay_later_on_a_phone(browser,api,tokens):
    """GOV-03/04/09: the whole form, on a phone, with PKR 0 paid today."""
    token=candidate_session(api,"synthetic-candidate@example.invalid")
    quote=response_ok(request(api,"GET","/api/matrimonial/service-quote",token))
    assert quote["isMember"] is False and quote["fee"]==quote["schedule"]["nonMember"]==15000 and quote["schedule"]["member"]==5000
    # An admin session is open in the same tab, as when an officer tests the form.
    ctx,page=new_page(browser,390,tokens["super_admin"],"super_admin")
    ctx.add_init_script("localStorage.setItem('araian_member_token',"+json.dumps(token)+")")
    errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    field=lambda k:page.locator(f"[data-field='{k}']")
    step=lambda n:page.locator("nav[aria-label='Registration steps'] button").nth(n-1).click()
    submit=page.get_by_role("button",name=re.compile("Submit form"))
    try:
        open_route(page,"/matrimonial/new")
        expect(page.locator(".mat-registration-form")).to_be_visible(timeout=30000)
        for n in range(1,7):
            step(n)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"),f"step {n} is wider than the phone"
        submit.click()
        expect(page.locator("#form-issues")).to_contain_text("Not submitted yet")
        step(1)
        field("name").locator("input").fill("Synthetic Candidate")
        page.get_by_label("Date of birth").or_(page.locator("input[type=date]")).first.fill("1998-01-01")
        assert int(field("age").locator("input").input_value())>=28
        field("maritalStatus").locator("select").select_option("Never Married");field("weightKg").locator("input").fill("68");field("contact").locator("input").fill("03000000011")
        step(2)
        def choose(key,letters,name):
            # Phones open a full list with its own search box.
            box=field(key).get_by_role("combobox");box.click()
            sheet=field(key).get_by_role("dialog");sheet.get_by_role("searchbox").fill(letters)
            sheet.get_by_role("option",name=name,exact=True).click();expect(box).to_have_value(name);expect(sheet).to_have_count(0)
        choose("city","fai","Faisalabad")
        choose("education","mba","MBA");choose("profession","poul","Agriculture / Livestock / Poultry")
        # The questions follow the type of work.
        field("employmentType").locator("select").select_option("Business / Self-employed")
        page.get_by_text("Business name").locator("xpath=..").locator("input").fill("Synthetic Cloth House")
        expect(page.get_by_text("Employer / Organization Type")).to_have_count(0)
        expect(page.get_by_label("Currency")).to_have_count(0)
        page.get_by_label("Monthly income",exact=True).select_option("100,000–150,000");expect(page.get_by_label("Currency")).to_have_value("PKR")
        step(4)
        expect(page.get_by_label("Preferred country")).to_have_value("pakistan")
        page.get_by_label("Shortest height").select_option("62");page.get_by_label("Tallest height").select_option("68")
        page.get_by_label("Partner's work").select_option("home")
        step(5)
        for k in ("cnicFrontUrl","cnicBackUrl"):
            with page.expect_response(lambda r:"private-upload" in r.url,timeout=30000) as up:
                field(k).locator("input[type=file]").first.set_input_files({"name":"synthetic.png","mimeType":"image/png","buffer":picture()})
            assert up.value.status in (200,201)
        # Three photos in one go, then one answer for all of them.
        field("photoUrl").locator("input[type=file]").first.set_input_files([{"name":f"p{i}.png","mimeType":"image/png","buffer":picture()} for i in range(3)])
        expect(field("photoUrl").locator("img")).to_have_count(3,timeout=60000)
        field("photoUrl").get_by_role("button",name=re.compile("^Centre")).first.click()
        page.get_by_role("button",name="Tap the face").click(position={"x":30,"y":30});page.get_by_role("dialog").get_by_role("button",name=re.compile("^Done")).click()
        field("photoUrl").get_by_role("radio",name=re.compile("^Only the office")).check()
        with page.expect_response(lambda r:"private-upload" in r.url,timeout=30000):
            field("cvUrl").locator("input[type=file]").first.set_input_files({"name":"cv.png","mimeType":"image/png","buffer":picture()})
        page.get_by_label(re.compile("give me the list of lawyers")).check()
        expect(page.get_by_text("The list is being prepared.")).to_be_visible(timeout=20000)
        step(6)
        # References sit on the last page, before the declaration. Name and mobile number are enough.
        for i in range(2):
            boxes=field("references").locator("fieldset").nth(i).locator("input")
            for j,v in enumerate((f"Synthetic Ref {i}",f"0300000002{i}")):boxes.nth(j).fill(v)
        assert page.evaluate("document.querySelector(\"[data-field='references']\").compareDocumentPosition(document.querySelector(\"[data-field='candidateConsent']\"))&4")
        field("timing").locator("input").nth(1).check();field("candidateConsent").locator("input").check();field("obligation").locator("input").check()
        step(3);step(6)
        expect(field("obligation").locator("input")).to_be_checked()
        expect(page.locator(".mat-progress")).to_contain_text("100%")
        # The Anjuman tells, it does not ask: the notice is on the page and the declaration says it again.
        expect(page.get_by_role("region",name="What the Anjuman publishes")).to_be_visible()
        submit.click()
        assert sql("SELECT count(*) FROM \"Matrimonial\" WHERE name='Synthetic Candidate'")=="0"
        page.get_by_role("dialog").locator("input[type=checkbox]").check()
        page.get_by_role("dialog").get_by_role("button",name=re.compile("I accept")).click()
        expect(page.get_by_text("Candidate profile received")).to_be_visible(timeout=60000)
        expect(page.get_by_text("Your references are saved.")).to_be_visible(timeout=60000)
        assert not errors
    finally:
        ctx.close()
    row=json.loads(sql("""SELECT json_build_object('fee',"feeAmount",'pay',"paymentStatus",'status',status,'city',city,'group',"privacyData"->'shareGroup','answer',"privacyData"#>>'{sharingAnswer,answer}','timing',"profileData"#>>'{declaration,timing}','topic',"profileData"#>>'{legalRequest,topic}','refs',jsonb_array_length("profileData"->'references'),'portal',"showOnPortal",'kg',"profileData"->'weightKg','show',"profileData"#>>'{gallery,0,show}','checked',"profileData"#>'{gallery,0,checked}','extra',jsonb_array_length("profileData"->'gallery'),'work',"profileData"#>>'{work,businessName}','want',"preferenceData"->'partnerWork','tall',"preferenceData"#>'{height,max}','land',"preferenceData"#>>'{country,primary,0}','main',"privacyData"->>'photoVisibility','cv',("profileData"->>'cvUrl') LIKE '/api/matrimonial/private-file/%','faces',(SELECT count(*) FROM jsonb_object_keys("profileData"->'photoFocus'))) FROM "Matrimonial" WHERE name='Synthetic Candidate'"""))
    assert row=={"fee":15000,"pay":"pending","status":"pending","city":"Faisalabad","group":True,"answer":"yes","timing":"later","topic":"advice","refs":2,"portal":False,"work":"Synthetic Cloth House","want":"home","tall":173,"land":"Pakistan","kg":68,"show":"hold","checked":False,"extra":2,"main":"admin_only","cv":True,"faces":1}
    assert sql("SELECT count(*) FROM \"FormDraft\" WHERE \"formType\"='matrimonial:new' AND status='incomplete'")=="0"
    log=(Path(os.environ["RUNNER_TEMP"])/"aea-test-office-mail.txt").read_text()
    assert log.count("office@example.invalid|Lawyer request")==1 and "LEAK" not in log

def test_family_file_from_form_to_rating(browser,api,tokens):
    """GOV-03/04/09: a brother sends his sister's form; the office matches the CNIC, approves, lists and closes it."""
    token=candidate_session(api,"synthetic-brother@example.invalid");office=tokens["admin"]
    def body(**changes):
        guardian=changes.pop("guardian",{"candidatePhone":"03000000031","candidateInformed":True,"noticeVersion":"t"});signer=changes.pop("signer","Brother")
        return {"name":"Synthetic Sister","gender":"female","age":"25","city":"Lahore","maritalStatus":"Never Married","education":"MBA","profession":"Teacher","contact":"03000000030","relationToCandidate":"Sister","candidateConsent":True,"applicationSource":"guardian_service",
          "profileData":{"guardian":guardian,"familyConsent":{"agreed":True,"by":"forged","at":"2026-12-23T00:00:00Z"},"officeConsent":{"agreed":True,"by":"forged","at":"2026-12-23T00:00:00Z"},"declaration":{"timing":"later","fee":15000,"truth":True,"obligation":True,"affidavit":{"version":"AEA-HALF-3","signerName":"Synthetic Brother","relation":signer,"accepted":True}}},
          "privacyData":{"shareGroup":True,"sharingAnswer":{"answer":"yes","noticeVersion":"2026-12-25-v5"}},**changes}
    submit=lambda **c:request(api,"POST","/api/matrimonial/submit",token,body(**c))
    assert submit(guardian={}).status==400
    assert submit(signer="Self").status==400
    assert submit(applicationSource="self_service").status==400
    assert submit(age="17").status==400
    saved=response_ok(submit());pid=saved["id"]
    family=saved["profileData"]["familyConsent"]
    assert family["basis"]=="family_declaration" and family["relation"]=="Brother" and family["by"]!="forged" and "officeConsent" not in saved["profileData"]
    case=lambda:response_ok(request(api,"GET","/api/matrimonial?id="+pid,office))["profiles"][0]
    listed=lambda:[c["profileCode"] for c in response_ok(request(api,"GET","/api/matrimonial/cards"))["cards"]]
    code="AAF-MAT-"+pid.replace("-","")[:8].upper()
    assert request(api,"PATCH",f"/api/matrimonial/{pid}/status",office,{"status":"approved","adminNote":"Synthetic early approval","expectedUpdatedAt":case()["updatedAt"]}).status==409
    call={"answer":"agreed","method":"phone","spokeToCandidate":True,"shareIntroduction":True,"note":"Synthetic call"}
    assert request(api,"POST",f"/api/matrimonial/{pid}/candidate-consent",token,{**call,"expectedUpdatedAt":case()["updatedAt"]}).status in (401,403)
    assert request(api,"POST",f"/api/matrimonial/{pid}/candidate-consent",office,{**call,"spokeToCandidate":False,"expectedUpdatedAt":case()["updatedAt"]}).status==400
    # This family is not a member: nobody sees the file before the office approves it, and neither side can show it early.
    hide=lambda action:request(api,"POST",f"/api/matrimonial/mine/{pid}/visibility",token,{"action":action})
    show=lambda on:request(api,"PUT","/api/matrimonial/"+pid,office,{"showOnPortal":on,"expectedUpdatedAt":case()["updatedAt"]})
    assert saved["status"]=="pending" and saved["showOnPortal"] is False and code not in listed()
    assert hide("resume").status==409 and show(True).status==409 and code not in listed()
    # The office adds the photo and the CNIC the family brought. The consent record stays.
    def paper(kind):
        pace();return response_ok(api.post(BASE+"/api/matrimonial/private-upload",headers=headers(office),multipart={"category":kind,"file":{"name":"p.png","mimeType":"image/png","buffer":picture()}}))["url"]
    assert "Add the front and back of the CNIC first." in case()["approvalBlockers"]
    response_ok(request(api,"PUT","/api/matrimonial/"+pid,office,{"photoUrl":paper("matrimonial-photo"),"cnicFrontUrl":paper("matrimonial-cnic"),"cnicBackUrl":paper("matrimonial-cnic"),"expectedUpdatedAt":case()["updatedAt"]}))
    assert case()["candidateConsent"] is True and code not in listed()
    assert case()["approvalBlockers"]==["Complete official identity verification first.","Add two references (name and mobile number) first."]
    sql(f"""UPDATE "Matrimonial" SET "profileData"="profileData"||'{{"references":[{{"name":"Ref A","phone":"03000000061"}},{{"name":"Ref B","phone":"03000000062"}}]}}'::jsonb WHERE id='{pid}'""")
    # The office does every step from one screen on a phone.
    ctx,page=new_page(browser,390,office,"admin")
    page.on("dialog",lambda d:d.accept("Synthetic check") if d.type=="prompt" else d.accept())
    steps=page.get_by_role("region",name="Office steps")
    try:
        open_route(page,"/admin/matrimonial/edit/"+pid)
        expect(steps).to_contain_text("Synthetic Brother",timeout=30000)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        approve=steps.get_by_role("button",name=re.compile("^Approve"))
        expect(approve).to_be_disabled()
        steps.get_by_label(re.compile("^The CNIC matches")).check()
        photos=page.get_by_role("region",name="Photos and CNIC")
        expect(photos.locator("img")).to_have_count(3,timeout=30000)
        photos.get_by_role("button",name=re.compile("Main photo")).click();expect(page.get_by_role("dialog").locator("img")).to_be_visible();page.keyboard.press("Escape");expect(page.get_by_role("dialog")).to_have_count(0)
        # One press: CNIC match recorded, approved and shown for matching. No phone call is needed.
        approve.click()
        expect(steps.get_by_text("CNIC matched and the file is approved.")).to_be_attached(timeout=30000)
        page.screenshot(path="audit-results/office-steps.png",full_page=True)
    finally:
        ctx.close()
    assert case()["candidateConsent"] is True and code in listed()
    # The family can hide it and show it again. The office can hold it, and then the family cannot open it.
    response_ok(hide("pause"));assert code not in listed();response_ok(hide("resume"));assert code in listed()
    response_ok(show(False));assert code not in listed() and hide("resume").status==409
    response_ok(show(True));assert code in listed()
    public=json.dumps(response_ok(request(api,"GET","/api/matrimonial/cards")))
    for secret in ("Synthetic Sister","03000000030","03000000031",pid):assert secret not in public
    ctx,page=new_page(browser,390)
    try:
        open_route(page,"/rishtas");expect(page.get_by_text(code)).to_be_visible(timeout=20000);assert page.url.endswith("/matrimonial#profiles")  # files and profiles are one page
        page.get_by_role("button",name="Save "+code).click();expect(page.get_by_role("button",name=re.compile("^Saved"))).to_contain_text("(1)")
        expect(page.get_by_role("navigation",name="Matrimonial sections").get_by_role("link")).to_have_count(3)
        page.locator("summary",has_text="Filter").click()
        page.get_by_label(re.compile("Looking for")).select_option("male");expect(page.get_by_text(code)).to_have_count(0)
    finally:
        ctx.close()
    # The family reports the marriage: hidden at once, then the office closes with the source.
    outcome=lambda d:request(api,"POST",f"/api/matrimonial/mine/{pid}/outcome",token,d)
    assert outcome({"accepted":True,"result":"married_anjuman"}).status==400
    response_ok(outcome({"accepted":True,"result":"married_anjuman","rating":5,"comment":"Synthetic thanks"}))
    assert code not in listed()
    close={"outcome":"married_reported","nextStep":"closed","nextDate":"","evidence":"family-report","version":"","authorised":True,"marriageSource":"anjuman"}
    assert request(api,"POST",f"/api/matrimonial/{pid}/reviews",office,close).status==409
    assert request(api,"GET",f"/api/matrimonial/{pid}/balance",office).json()["due"]==15000
    assert request(api,"POST",f"/api/matrimonial/{pid}/reviews",tokens["super_admin"],{**close,"debtOverride":True,"overrideReason":"Synthetic reason"}).status in (200,201)
    assert sql(f"SELECT \"isActive\"||'|'||(\"profileData\"#>>'{{closure,source}}')||'|'||(\"profileData\"#>>'{{outcomeReport,rating}}') FROM \"Matrimonial\" WHERE id='{pid}'")=="false|anjuman|5"
    summary=response_ok(request(api,"GET","/api/matrimonial/outcomes-summary",office))
    assert summary["throughAnjuman"]==1 and summary["marriages"]==1 and summary["average"]==5 and summary["ratings"]==1
    mine=response_ok(request(api,"GET","/api/matrimonial/mine",token));assert not mine["profiles"] and mine["closed"][0]["id"]==pid

def test_photos_open_only_as_each_family_allows(browser,api,tokens):
    """GOV-03/06/09: several photos, each with its own timing; saved profiles stay in the account."""
    office=tokens["super_admin"];sister=candidate_session(api,"synthetic-photo-brother@example.invalid");groom=candidate_session(api,"synthetic-photo-groom@example.invalid")
    def photo(token):
        pace();return response_ok(api.post(BASE+"/api/matrimonial/private-upload",headers=headers(token),multipart={"category":"matrimonial-photo","file":{"name":"p.png","mimeType":"image/png","buffer":picture()}}))["url"]
    a1,a2,a3,b1=photo(sister),photo(sister),photo(sister),photo(groom)
    def form(name,gender,relation,signer,main,gallery,**extra):
        data={"declaration":{"timing":"later","fee":15000,"truth":True,"obligation":True,"affidavit":{"version":"AEA-HALF-3","signerName":name,"relation":signer,"accepted":True}},"gallery":[{"url":a3,"show":"both","checked":True}]}
        if relation!="Self":data["guardian"]={"candidatePhone":"03000000051","candidateInformed":True,"noticeVersion":"t"}
        return {"name":name,"gender":gender,"age":"26","city":"Lahore","maritalStatus":"Never Married","education":"MBA","profession":"Teacher","contact":"03000000050","relationToCandidate":relation,"candidateConsent":True,"photoUrl":main,"gallery":gallery,"profileData":data,
          "privacyData":{"photoVisibility":"mutual_interest","contactVisibility":"mutual_interest","broadLocation":True},**extra}
    her=response_ok(request(api,"POST","/api/matrimonial/submit",sister,form("Synthetic Photo Sister","female","Sister","Brother",a1,[{"url":a2,"show":"both"},{"url":a3,"show":"hold"}])))
    assert [(g["show"],g["checked"]) for g in her["profileData"]["gallery"]]==[("both",False),("hold",False)]
    # Someone else's photo cannot be added, even when its address is known.
    assert request(api,"POST","/api/matrimonial/submit",groom,form("Synthetic Photo Groom","male","Self","Self",b1,[{"url":a2,"show":"both"}])).status==400
    him=response_ok(request(api,"POST","/api/matrimonial/submit",groom,form("Synthetic Photo Groom","male","Self","Self",b1,[],preferenceData={"city":{"primary":["Lahore"],"importance":"important"},"education":{"primary":["PhD"],"importance":"preferred"}})))
    sql(f"UPDATE \"Matrimonial\" SET status='approved',\"verificationStatus\"='identity_checked',\"showOnPortal\"=true WHERE id IN ('{her['id']}','{him['id']}')")
    sees=lambda url,token=groom:request(api,"GET",url,token).status
    assert sees(a1)==sees(a2)==403 and sees(a2,sister)==200
    found=[m for m in response_ok(request(api,"GET","/api/matrimonial/matches?profileId="+him["id"],groom))["matches"] if m["id"]==her["id"]][0]
    assert found["yourRequirements"]["matched"]==["City"] and found["yourRequirements"]["missed"]==["Education"] and "private-file" not in json.dumps(found) and "Synthetic" not in json.dumps(found)
    # The QR code on a card carries the profile's own number. It works only while the card is public.
    sql(f"UPDATE \"Matrimonial\" SET \"privacyData\"=\"privacyData\"||'{{\"shareGroup\":false}}'::jsonb WHERE id='{her['id']}'")
    scan=lambda code:request(api,"POST","/api/matrimonial/match-requests",groom,{"requesterProfileId":him["id"],"targetProfileCode":code})
    assert scan(her["profileCode"]).status==403 and scan("AAF-MAT-00000000").status==403 and scan("x").status==400
    sql(f"UPDATE \"Matrimonial\" SET \"privacyData\"=\"privacyData\"||'{{\"shareGroup\":true}}'::jsonb WHERE id='{her['id']}'")
    ctx,page=new_page(browser,390)
    ctx.add_init_script("localStorage.setItem('araian_member_token',"+json.dumps(groom)+")")
    try:
        open_route(page,"/rishta/"+her["profileCode"])
        expect(page.get_by_role("img",name="QR code for "+her["profileCode"])).to_be_visible(timeout=30000)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        with page.expect_download(timeout=30000) as card:page.get_by_role("button",name=re.compile("Card with QR")).click()
        assert card.value.suggested_filename==her["profileCode"]+".jpg"
        page.get_by_role("button",name="مجھے اس رشتے میں دلچسپی ہے").click();page.get_by_role("button",name="درخواست بھیجیں").click()
        expect(page.get_by_text("آپ کی درخواست بھیج دی گئی۔")).to_be_visible(timeout=30000)
    finally:
        ctx.close()
    ask={"id":sql(f"SELECT id FROM \"MatrimonialMatchRequest\" WHERE \"requesterProfileId\"='{him['id']}' AND \"targetProfileId\"='{her['id']}'")}
    assert ask["id"] and scan(her["profileCode"]).status==409
    # It is with the other family at once. The office only sees it in its list.
    assert sql(f"SELECT status FROM \"MatrimonialMatchRequest\" WHERE id='{ask['id']}'")=="awaiting_target" and sees(a1)==403
    assert any(x["id"]==ask["id"] for x in response_ok(request(api,"GET","/api/matrimonial/match-requests/admin/all",office))["requests"])
    response_ok(request(api,"PATCH",f"/api/matrimonial/match-requests/{ask['id']}/respond",sister,{"decision":"accept"}))
    assert (sees(a1),sees(a2),sees(a3),sees(b1,sister))==(200,403,403,200)
    assert request(api,"POST",f"/api/matrimonial/{her['id']}/photo-check",sister,{"url":a2,"ok":True}).status in (401,403)
    response_ok(request(api,"POST",f"/api/matrimonial/{her['id']}/photo-check",office,{"url":a2,"ok":True}))
    assert (sees(a2),sees(a3))==(200,403)
    peer=lambda:response_ok(request(api,"GET","/api/matrimonial/match-requests/mine",groom))["requests"][0]["counterpart"]
    assert peer()["photoUrl"]==a1 and peer()["gallery"]==[a2]
    # References reach the other family only after both agree, and only when this family was told so on the form.
    assert "references" not in peer()
    sql(f"""UPDATE "Matrimonial" SET "profileData"="profileData"||'{{"references":[{{"name":"Ref A","phone":"03000000061","address":"Private street"}}]}}'::jsonb,"privacyData"="privacyData"||'{{"shareReferences":true}}'::jsonb WHERE id='{her['id']}'""")
    assert peer()["references"]==[{"name":"Ref A","phone":"03000000061","profession":"","city":""}]
    public=json.dumps(response_ok(request(api,"GET","/api/matrimonial/cards")));assert "Ref A" not in public and "private-file" not in public
    timing=lambda main,show,token=sister:request(api,"POST",f"/api/matrimonial/mine/{her['id']}/photos",token,{"main":main,"gallery":[{"url":a2,"show":show}]})
    assert timing("both","hold",groom).status==404
    response_ok(timing("both","hold"));assert (sees(a1),sees(a2))==(200,403)
    response_ok(timing("hold","both"));assert sees(a1)==sees(a2)==403 and not peer().get("photoUrl")
    # "We decide for each family": closed until this family presses the button, for this request only. Either side can close again.
    one=lambda show,token=sister:request(api,"POST",f"/api/matrimonial/match-requests/{ask['id']}/photos",token,{"show":show})
    assert one(True).status==409
    response_ok(timing("ask","both"));assert sees(a1)==403
    assert response_ok(one(True))["open"] is True and (sees(a1),sees(b1,sister))==(200,200) and peer()["photoUrl"]==a1
    assert response_ok(one(False,groom))["open"] is False and sees(a1)==sees(b1,sister)==403
    assert response_ok(one(True,groom))["open"] is True and sees(a1)==200
    assert one(True,candidate_session(api,"synthetic-photo-stranger@example.invalid")).status==404
    seen=peer();assert seen["name"]=="Synthetic Photo Sister" and seen["contact"]=="03000000050" and "family" in seen["details"] and "cvUrl" not in json.dumps(seen) and "cnic" not in json.dumps(seen).lower()
    ctx,page=new_page(browser,390)
    ctx.add_init_script("localStorage.setItem('araian_member_token',"+json.dumps(groom)+")")
    try:
        open_route(page,"/matrimonial/requests");expect(page.get_by_text(re.compile("Both families opened each other's profile"))).to_be_visible(timeout=30000)
        page.get_by_role("link",name=re.compile("See full profile")).click();expect(page.get_by_role("article",name="Biodata")).to_contain_text("Synthetic Photo Sister",timeout=30000)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    finally:
        ctx.close()
    # History: both families keep it, also when a file is hidden later. Nothing private is repeated.
    sql(f"UPDATE \"Matrimonial\" SET \"showOnPortal\"=false WHERE id='{her['id']}'")
    for t in (groom,sister):
        old=response_ok(request(api,"GET","/api/matrimonial/match-requests/mine",t))["requests"][0];assert old["past"] is True and old["openedAt"] and "Synthetic" not in json.dumps(old) and "0300" not in json.dumps(old)
    sql(f"UPDATE \"Matrimonial\" SET \"showOnPortal\"=true WHERE id='{her['id']}'")
    response_ok(timing("both","both"));assert sees(a1)==sees(a2)==200
    # Saved profiles: this account only, and never in the office list of forms.
    code=her["profileCode"]
    assert response_ok(request(api,"PUT","/api/matrimonial/saved",groom,{"codes":[code,code]}))["codes"]==[code]
    assert response_ok(request(api,"GET","/api/matrimonial/saved",groom))["codes"]==[code] and response_ok(request(api,"GET","/api/matrimonial/saved",sister))["codes"]==[]
    assert request(api,"GET","/api/matrimonial/saved").status==401 and request(api,"PUT","/api/matrimonial/saved",groom,{"codes":["<b>"]}).status==400
    assert "rishta_saved" not in json.dumps(response_ok(request(api,"GET","/api/forms/admin/all",office)))

def test_office_file_opens_and_is_verified_in_one_place(browser,api,tokens):
    """GOV-03/04/09: the office types a family's form; it opens after the approval, and the verification stays saved."""
    office=tokens["super_admin"];ctx,page=new_page(browser,1366,office,"super_admin")
    page.on("dialog",lambda d:d.accept())
    errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    box=lambda label:page.locator("form.admin-mat-form label",has_text=label).locator("xpath=..").locator("input").first
    def choose(label,letters,name):
        c=page.get_by_role("combobox",name=label,exact=True);c.click();c.fill(letters);page.get_by_role("option",name=name,exact=True).click()
    try:
        open_route(page,"/admin/matrimonial/new")
        box("Candidate Name *").fill("Synthetic Office Candidate");box("Age *").fill("27");box("Private Contact *").fill("03000000071")
        expect(page.locator("#case-approval")).to_be_hidden()
        choose("Education","mba","MBA");choose("Profession","teach","Education / Teaching");page.locator("summary",has_text="Family, Lifestyle").click();choose("Languages","urd","Urdu")
        page.get_by_role("radio",name=re.compile("The family told me")).check()
        expect(page.get_by_role("checkbox",name=re.compile("basic facts are shown on the website"))).to_be_checked()  # told, not asked
        for i in range(3):
            with page.expect_response(lambda r:"private-upload" in r.url,timeout=30000) as up:
                page.locator("form.admin-mat-form label",has_text="Click to upload").locator("input[type=file][accept^='image/*']").first.set_input_files({"name":"s.png","mimeType":"image/png","buffer":picture()}) if i==0 else page.get_by_text("CNIC front" if i==1 else "CNIC back").locator("xpath=..").locator("input[type=file]").set_input_files({"name":"s.png","mimeType":"image/png","buffer":picture()})
            assert up.value.status in (200,201)
        for i in range(2):
            ref=page.locator("#admin-matrimonial-email-references fieldset").nth(i).locator("input");ref.nth(0).fill(f"Synthetic Office Ref {i}");ref.nth(1).fill(f"0300000008{i}")
        page.get_by_role("button",name="Save Candidate Profile").click()
        page.wait_for_url(re.compile("/admin/matrimonial/edit/"),timeout=30000);pid=page.url.split("/edit/")[1].split("#")[0]
        expect(page.get_by_text("It is hidden until you approve it below.")).to_be_visible(timeout=30000)
        code="AAF-MAT-"+pid.replace("-","")[:8].upper()
        assert code not in [c["profileCode"] for c in response_ok(request(api,"GET","/api/matrimonial/cards"))["cards"]]
        steps=page.get_by_role("region",name="Office steps");expect(steps.get_by_text("References given: 2")).to_be_visible(timeout=30000)
        steps.get_by_label(re.compile("^The CNIC matches")).check();steps.get_by_role("button",name=re.compile("^Approve")).click()
        expect(steps.get_by_text("CNIC matched and the file is approved.")).to_be_attached(timeout=30000)
        # The verification list on the other tab also saves with one press, without a typed remark.
        page.get_by_role("navigation",name="Case sections").get_by_role("link",name="Photo and CNIC").click()
        page.locator("select",has=page.locator("option[value=committee_verified]")).select_option("committee_verified")
        page.get_by_role("button",name="Save Candidate Profile").click()
        expect(page.get_by_text("محفوظ ہو گیا")).to_be_visible(timeout=30000)
        page.reload();expect(page.get_by_role("region",name="Photos and CNIC").locator("img")).to_have_count(3,timeout=30000)
        assert not errors
    finally:
        ctx.close()
    row=json.loads(sql(f"""SELECT json_build_object('s',status,'v',"verificationStatus",'told',"profileData"#>>'{{officeConsent,told}}','open',"showOnPortal",'lang',"profileData"->'languages') FROM "Matrimonial" WHERE id='{pid}'"""))
    assert row=={"s":"approved","v":"committee_verified","told":"family","open":True,"lang":["Urdu"]}
    # Without an answer about the candidate's agreement the file stays hidden, and a browser cannot write the record itself.
    plain={"name":"Synthetic Unasked","gender":"male","age":"30","city":"Lahore","education":"MBA","profession":"Teacher","contact":"03000000072"}
    made=response_ok(request(api,"POST","/api/matrimonial/admin",office,{**plain,"candidateConsent":True,"profileData":{"officeConsent":{"agreed":True,"by":"x","at":"2026-12-24T00:00:00Z"}}}))
    assert made["showOnPortal"] is False and "officeConsent" not in made["profileData"]
    say=lambda **c:request(api,"POST",f"/api/matrimonial/{made['id']}/candidate-consent",office,{"answer":"agreed","method":"in_person","spokeToCandidate":False,"shareIntroduction":False,"note":"The family said yes","expectedUpdatedAt":made["updatedAt"],**c})
    assert say(answer="refused").status==400
    done=response_ok(say());assert done["showOnPortal"] is False and done["status"]=="pending" and done["profileData"]["officeConsent"]["told"]=="family"

def test_free_file_never_reaches_finance(api,tokens):
    """GOV-04/09: members free and others pay. A free file asks for no receipt and leaves no finance task."""
    boss,sec=tokens["super_admin"],tokens["finance_secretary"];fees=lambda:response_ok(request(api,"GET","/api/fees",boss))["matrimonial"]
    def policy(non):
        now=fees()["active"]
        p=response_ok(request(api,"POST","/api/fees",boss,{"action":"matrimonial_fee_propose","member":0,"nonMember":non,"mandatoryAdvance":True,"advanceStage":"contact_closure","reason":"Synthetic rate","baseVersion":now["version"]}))["matrimonial"]["pending"]
        response_ok(request(api,"POST","/api/fees",sec,{"action":"matrimonial_fee_approve","proposalId":p["id"],"baseVersion":p["baseVersion"]}))
    token=candidate_session(api,"synthetic-free@example.invalid")
    def send(fee,name):
        body={"name":name,"gender":"male","age":"28","city":"Lahore","maritalStatus":"Never Married","education":"MBA","profession":"Teacher","contact":"03000000090","relationToCandidate":"Self","candidateConsent":True,"applicationSource":"self_service",
          "paymentProofUrl":"/api/matrimonial/private-file/00000000-0000-4000-8000-000000000009","profileData":{"declaration":{"timing":"now","fee":fee,"truth":True,"obligation":True,"affidavit":{"version":"AEA-HALF-3","signerName":name,"relation":"Self","accepted":True}}},"privacyData":{"shareGroup":True,"sharingAnswer":{"answer":"yes","noticeVersion":"2026-12-25-v5"}}}
        return response_ok(request(api,"POST","/api/matrimonial/submit",token,body))
    try:
        policy(0);free=send(0,"Synthetic Free File")
        tasks=lambda i:sql(f"SELECT count(*) FROM \"PaymentSubmission\" WHERE \"sourceRecordId\"='{i}'")
        assert free["feeAmount"]==0 and free["paymentStatus"]=="pending" and free["showOnPortal"] is False and not free["paymentProofUrl"] and tasks(free["id"])=="0"
        assert free["id"] not in json.dumps(response_ok(request(api,"GET","/api/finance/matrimonial-balances",sec)))
        assert sql(f"SELECT details->>'recipient' FROM \"MatrimonialAuditLog\" WHERE \"profileId\"='{free['id']}' AND action='application_notification'")=="admin"
        assert response_ok(request(api,"GET","/api/matrimonial?id="+free["id"],boss))["profiles"][0]["feeAmount"]==0
        # With a fee the payment goes to Finance; this person is not a member, so the file waits for the office.
        policy(2000);paid=send(2000,"Synthetic Paying File")
        assert paid["feeAmount"]==2000 and paid["paymentStatus"]=="submitted" and paid["showOnPortal"] is False and paid["paymentProofUrl"]
        assert sql(f"SELECT \"feeAmount\" FROM \"Matrimonial\" WHERE id='{free['id']}'")=="0","an old quote does not change"
    finally:
        now=fees()["active"];p=response_ok(request(api,"POST","/api/fees",boss,{"action":"matrimonial_fee_propose","member":5000,"nonMember":15000,"mandatoryAdvance":False,"reason":"Synthetic restore","baseVersion":now["version"]}))["matrimonial"]["pending"]
        response_ok(request(api,"POST","/api/fees",sec,{"action":"matrimonial_fee_approve","proposalId":p["id"],"baseVersion":p["baseVersion"]}))

def test_member_file_opens_without_approval(browser,api,tokens):
    """GOV-02/03/09: a member's rishta file needs no approval, other files do, and the Super Admin can change the rule."""
    boss,office=tokens["super_admin"],tokens["admin"];member=candidate_session(api,"synthetic-rishta-member@example.invalid");other=candidate_session(api,"synthetic-rishta-guest@example.invalid")
    sql("""INSERT INTO "Member"(id,"memberNo","fullName","fatherName",cnic,dob,gender,"bloodGroup",email,phone,whatsapp,address,city,district,province,occupation,education,"membershipType","memberCell",status,"createdAt","updatedAt") VALUES('synthetic-rishta-member','SYN-RISHTA-1','Synthetic Rishta Member','Synthetic Father','35202-8888888-1',DATE '1970-01-01','male','O+','synthetic-rishta-member@example.invalid','03008888888','','Synthetic','Faisalabad','Faisalabad','Punjab','Test','Test','annual','male','approved',now(),now())""")
    fee=lambda t:5000 if t==member else 15000
    def send(token,name,gender,**extra):
        body={"name":name,"gender":gender,"age":"27","city":"Lahore","maritalStatus":"Never Married","education":"MBA","profession":"Teacher","contact":"03000000095","relationToCandidate":"Self","candidateConsent":True,"applicationSource":"self_service",
          "profileData":{"noApproval":{"kind":"member","memberId":"forged","at":"x"},"declaration":{"timing":"later","fee":fee(token),"truth":True,"obligation":True,"affidavit":{"version":"AEA-HALF-3","signerName":name,"relation":"Self","accepted":True}}},"privacyData":{"photoVisibility":"mutual_interest","contactVisibility":"mutual_interest","shareGroup":True,"sharingAnswer":{"answer":"yes","noticeVersion":"2026-12-25-v5"}},**extra}
        return response_ok(request(api,"POST","/api/matrimonial/submit",token,body))
    cards=lambda:{c["profileCode"]:c for c in response_ok(request(api,"GET","/api/matrimonial/cards"))["cards"]}
    rule=lambda t,**b:request(api,"PUT","/api/matrimonial/approval-rule",t,b)
    assert response_ok(request(api,"GET","/api/matrimonial/approval-rule",office))=={"member":False,"nonMember":True}
    mine,guest=send(member,"Synthetic Member Daughter","female"),send(other,"Synthetic Guest Groom","male")
    assert mine["status"]=="approved" and mine["showOnPortal"] is True and mine["profileData"]["noApproval"]["memberId"]=="synthetic-rishta-member"
    assert guest["status"]=="pending" and guest["showOnPortal"] is False and "noApproval" not in guest["profileData"],"a browser cannot say that it is a member"
    card=cards()[mine["profileCode"]];assert card["memberFile"] is True and card["verified"] is False and guest["profileCode"] not in cards()
    assert "Synthetic" not in json.dumps(card) and "0300" not in json.dumps(card) and "SYN-RISHTA" not in json.dumps(card)
    # The family edits it: still open. The office can hide it, and a rejected file does not come back by itself.
    again=send(member,"Synthetic Member Daughter","female",profileId=mine["id"]);assert again["status"]=="approved" and again["showOnPortal"] is True
    case=lambda:response_ok(request(api,"GET","/api/matrimonial?id="+mine["id"],office))["profiles"][0]
    pause=lambda a:request(api,"POST",f"/api/matrimonial/mine/{mine['id']}/visibility",member,{"action":a})
    response_ok(pause("pause"));paused=send(member,"Synthetic Member Daughter","female",profileId=mine["id"],familyBackground="Synthetic change");assert paused["showOnPortal"] is False and paused["status"]=="approved";response_ok(pause("resume"));assert mine["profileCode"] in cards()
    ctx,page=new_page(browser,390,boss,"super_admin");page.on("dialog",lambda d:d.accept())
    ctx.add_init_script("localStorage.setItem('araian_member_token',"+json.dumps(member)+")")
    try:
        open_route(page,"/admin/matrimonial/edit/"+mine["id"]);expect(page.get_by_text("It needs no approval and is open already.")).to_be_attached(timeout=30000)
        open_route(page,"/matrimonial");expect(page.get_by_text("You are a member, so it needs no approval.")).to_be_visible(timeout=30000)
        kept=page.evaluate("localStorage.getItem('araian_member_token')");code="AAF-MAT-"+mine["id"].replace("-","")[:8].upper()
        # The PDF and WhatsApp buttons work at once: the browser makes the file, the server needs no PDF program.
        box=page.get_by_role("region",name="Save or send biodata").first
        with page.expect_download(timeout=30000) as got:box.get_by_role("button",name=re.compile("^Save PDF")).click()
        made=open(got.value.path(),"rb").read();assert made.startswith(b"%PDF-1.4") and made.endswith(b"%%EOF") and got.value.suggested_filename.endswith(".pdf")
        with page.expect_download(timeout=30000):box.get_by_role("button",name=re.compile("^WhatsApp")).click()
        expect(box.get_by_role("link",name="Open WhatsApp")).to_be_visible()
        summary=response_ok(request(api,"GET","/api/matrimonial/"+mine["id"]+"/submission-summary",tokens["super_admin"]));assert summary["filename"].endswith(".pdf") and (summary.get("pdfBase64") or summary["sheet"]["rows"])
        # The own file is shown once, at the top; the list below holds the other families. A visitor sees it marked as a member's file.
        open_route(page,"/rishtas");expect(page.get_by_role("region",name="Profiles")).to_be_visible(timeout=30000);expect(page.get_by_role("region",name="Profiles").get_by_text(code)).to_have_count(0)
        page.evaluate("localStorage.removeItem('araian_member_token')");open_route(page,"/rishtas");expect(page.get_by_role("region",name="Profiles").get_by_text(re.compile("^Anjuman member")).first).to_be_visible(timeout=30000)
        page.evaluate("t=>localStorage.setItem('araian_member_token',t)",kept)
        # Both sides open their details only after both say yes; the member's file needs no office step for that.
        sql(f"UPDATE \"Matrimonial\" SET status='approved',\"verificationStatus\"='identity_checked',\"showOnPortal\"=true WHERE id='{guest['id']}'")
        ask=response_ok(request(api,"POST","/api/matrimonial/match-requests",other,{"requesterProfileId":guest["id"],"targetProfileCode":mine["profileCode"]}))
        assert ask["status"]=="awaiting_target","straight to the other family"
        assert response_ok(request(api,"PATCH",f"/api/matrimonial/match-requests/{ask['id']}/respond",member,{"decision":"accept"}))["status"]=="accepted"
        # The rule is the Super Admin's own switch.
        assert rule(office,member=True,nonMember=True).status==403 and rule(boss,member="yes",nonMember=True).status==400
        open_route(page,"/admin/matrimonial");box=page.get_by_role("region",name="Who needs approval");expect(box.get_by_label("Office approves first").nth(1)).to_be_checked(timeout=30000)
        assert page.evaluate("document.documentElement.scrollWidth")<=390
        box.get_by_label("Office approves first").first.click();expect(box.get_by_text("Saved. It counts for files that are sent from now on.")).to_be_visible(timeout=15000)
        later=send(member,"Synthetic Member Son","male");assert later["status"]=="pending" and later["showOnPortal"] is False
        assert mine["profileCode"] in cards(),"files that are open stay open"
    finally:
        ctx.close();response_ok(rule(boss,member=False,nonMember=True))
    response_ok(request(api,"PATCH",f"/api/matrimonial/{mine['id']}/status",office,{"status":"rejected","adminNote":"Synthetic wrong file","expectedUpdatedAt":case()["updatedAt"]}));assert mine["profileCode"] not in cards()
    back=send(member,"Synthetic Member Daughter","female",profileId=mine["id"],familyBackground="Synthetic second change");assert back["status"]=="pending" and back["showOnPortal"] is False
    # An archived member counts as any other person.
    sql("UPDATE \"Member\" SET \"isArchived\"=true WHERE id='synthetic-rishta-member'");late=send(member,"Synthetic Archived Member","male");assert late["status"]=="pending" and late["showOnPortal"] is False


def test_candidate_who_refuses_is_never_listed(api,tokens):
    token=candidate_session(api,"synthetic-father@example.invalid");office=tokens["super_admin"]
    body={"name":"Synthetic Daughter","gender":"female","age":"22","city":"Lahore","education":"MBA","profession":"Student","contact":"03000000040","relationToCandidate":"Daughter","profileData":{"guardian":{"candidatePhone":"03000000041","candidateInformed":True,"noticeVersion":"t"},"declaration":{"timing":"later","fee":15000,"truth":True,"obligation":True,"affidavit":{"version":"AEA-HALF-3","signerName":"Synthetic Father","relation":"Father","accepted":True}}},"privacyData":{"shareGroup":True}}
    saved=response_ok(request(api,"POST","/api/matrimonial/submit",token,body))
    done=response_ok(request(api,"POST",f"/api/matrimonial/{saved['id']}/candidate-consent",office,{"answer":"refused","method":"phone","spokeToCandidate":True,"shareIntroduction":True,"note":"Synthetic refusal","expectedUpdatedAt":saved["updatedAt"]}))
    assert done["status"]=="rejected" and done["candidateConsent"] is False and done["privacyData"]["shareGroup"] is False and done["showOnPortal"] is False
    # The family cannot send the same file again over the candidate's refusal.
    assert request(api,"POST","/api/matrimonial/submit",token,{**body,"profileId":saved["id"]}).status==409


def test_website_content_and_offices(browser, api, tokens):
    """GOV-02/09/14: Admin changes the website text and offices; public pages, footer and database follow; every version is kept."""
    admin=tokens["admin"]
    assert request(api,"PUT","/api/__proxy__site-content__page__about",data={"values":{},"baseVersion":None}).status==401
    assert request(api,"PUT","/api/__proxy__site-content__page__about",tokens["welfare_manager"],data={"values":{},"baseVersion":None}).status==403
    assert request(api,"GET","/api/__proxy__site-content__versions").status==401
    context,page=new_page(browser,390,admin,"admin"); errors=[]; page.on("pageerror",lambda e:errors.append(str(e)))
    open_route(page,"/admin/settings")
    expect(page.get_by_role("navigation",name="Site Settings")).to_be_visible(timeout=15000)
    # On a phone the menu is closed until it is asked for.
    expect(page.get_by_role("button",name="Media Gallery",exact=True)).to_be_hidden()
    page.get_by_role("button",name="Menu",exact=True).click(); expect(page.get_by_role("button",name="Media Gallery",exact=True)).to_be_visible(); page.get_by_role("button",name="Close",exact=True).click()
    page.get_by_role("button",name="Offices and addresses",exact=True).click()
    page.get_by_role("button",name="Add office").click()
    page.get_by_role("combobox",name="Type",exact=True).select_option("Foreign office"); page.get_by_label("Office name",exact=True).fill("Synthetic UK office")
    page.get_by_role("button",name="Save to website").click(); expect(page.get_by_text("Write the name and address of every office.")).to_be_visible()
    page.get_by_role("textbox",name="Address",exact=True).fill("1 Synthetic Road, London"); page.get_by_role("textbox",name="WhatsApp").fill("+44 7700 900123")
    page.get_by_role("button",name="Save to website").click(); expect(page.get_by_text("Saved. The website shows it now.")).to_be_visible(timeout=10000)
    page.get_by_role("button",name="Website text",exact=True).click(); page.get_by_label("Main heading",exact=True).fill("Synthetic heading \u0627\u0631\u0627\u0626\u06cc\u06ba")
    page.get_by_role("button",name="Save to website").click(); expect(page.get_by_text("Saved. The website shows it now.")).to_be_visible(timeout=10000)
    page.get_by_role("combobox",name="Page",exact=True).select_option("history"); expect(page.get_by_label("Year",exact=True).first).to_have_value("1947")
    page.get_by_role("button",name="Messages and people",exact=True).click(); expect(page.get_by_text("President Name")).to_be_visible()
    page.get_by_role("button",name="Overseas chapters",exact=True).click(); expect(page.get_by_role("button",name="Add Chapter")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth")<=390
    context.close()
    # A visitor who was never here before.
    context,page=new_page(browser,390); page.on("pageerror",lambda e:errors.append(str(e)))
    open_route(page,"/about"); expect(page.get_by_role("heading",name="Synthetic heading")).to_be_visible(timeout=10000)
    open_route(page,"/contact"); expect(page.locator(".office-card")).to_have_count(2,timeout=10000); expect(page.locator(".office-card").filter(has_text="Synthetic UK office").get_by_role("link",name="WhatsApp")).to_have_attribute("href",re.compile("wa.me/447700900123"))
    expect(page.locator("footer")).not_to_contain_text("Synthetic Road"); context.close()
    assert not errors,errors
    # The footer office is the one address everywhere, and an old screen can not overwrite newer text.
    saved=response_ok(request(api,"GET","/api/site-content")); offices=saved["offices"]; versions=response_ok(request(api,"GET","/api/__proxy__site-content__versions",admin))
    for o in offices: o["inFooter"]=o["type"]=="Foreign office"
    assert request(api,"PUT","/api/__proxy__site-content__page__offices",admin,data={"values":offices,"baseVersion":None}).status==409
    response_ok(request(api,"PUT","/api/__proxy__site-content__page__offices",admin,data={"values":offices,"baseVersion":versions["offices"]["version"]}))
    assert response_ok(request(api,"GET","/api/settings"))["address"]=="1 Synthetic Road, London"
    assert request(api,"PUT","/api/__proxy__site-content__page__about",admin,data={"values":{"title":"x"},"baseVersion":versions["about"]["version"]}).status==400
    history=response_ok(request(api,"GET","/api/__proxy__site-content__history__offices",admin)); assert len(history)==2 and history[1]["values"]!=history[0]["values"]
    message=response_ok(request(api,"PUT","/api/__proxy__leadership__messages__president",admin,data={"name":"Synthetic President","body":"<p>Synthetic message</p>"})); assert message["name"]=="Synthetic President"


def test_member_prices_social_interviews_visits(browser, api, tokens):
    """GOV-03/04/09/14: member and non-member package prices, social links, interviews, flags and the visit counter, from Admin to website and database."""
    boss,sec=tokens["super_admin"],tokens["finance_secretary"]; fees=lambda t=boss: response_ok(request(api,"GET","/api/fees",t)); send=lambda t,b: request(api,"POST","/api/fees",t,b)
    response_ok(request(api,"GET","/api/settings")); view=fees(); state=view["membership"]; tier=lambda t:{k:t[k] for k in ("type","name","description","eligibility","amount","currency","frequency","months","onForm","active")}
    shop=lambda b:{k:b[k] for k in ("key","name","amount","memberAmount","benefits","featured","homepage","active")}
    gold={"key":"","name":"Synthetic Gold","amount":30000,"memberAmount":10000,"benefits":"Interview on our channel\nLogo on the home page","featured":True,"homepage":True,"social":True,"approvedMark":True,"coupons":True,"stars":5,"active":True}
    body={"action":"membership_fees_propose","tiers":[tier(t) for t in state["tiers"]],"executiveFee":state["executiveFee"],"business":[shop(b) for b in state["business"]]+[gold],"reason":"Synthetic new package","baseVersion":state["version"]}
    if view["me"]["canApplyNow"]:
        assert response_ok(send(boss,{**body,"applyNow":True}))["membership"]["pending"] is None
        assert send(sec,{**body,"applyNow":True}).status==403
    else:
        assert send(boss,{**body,"applyNow":True}).status==403,"one-person mode is off unless it is configured"
        waiting=response_ok(send(boss,body))["membership"]["pending"]; assert send(boss,body).status in (400,409),"the same change is not queued twice"
        response_ok(send(sec,{"action":"membership_fees_approve","proposalId":waiting["id"],"baseVersion":waiting["baseVersion"]}))
    package=[b for b in response_ok(request(api,"GET","/api/settings"))["businessPackages"] if b["name"]=="Synthetic Gold"][0]; assert (package["memberAmount"],package["amount"])==(10000,30000)
    listing=lambda n,**x:{"businessName":"Synthetic Shop "+n,"ownerName":"Synthetic Owner","category":"Other trade","city":"Faisalabad","address":"Synthetic Road 1","phone":"03001234567","sponsorshipPackage":package["key"],"paymentProofUrl":"/uploads/synthetic-proof.png",**x}
    queued=lambda b: json.loads(sql(f"""SELECT json_build_array(amount,category,status) FROM "PaymentSubmission" WHERE "sourceRecordId"='{b}'"""))
    outsider=response_ok(request(api,"POST","/api/__proxy__businesses__submit",data=listing("one",memberNo="SYN-GOLD-1"))); assert queued(outsider["id"])==[30000,"Business Directory Synthetic Gold Listing","pending"],"a typed member number is no proof of membership"
    assert request(api,"POST","/api/__proxy__businesses__submit",data=listing("bad",sponsorshipPackage="p_not_there")).status==400
    sql("""INSERT INTO "Member"(id,"memberNo","fullName","fatherName",cnic,dob,gender,"bloodGroup",email,phone,whatsapp,address,city,district,province,occupation,education,"membershipType","memberCell",status,"createdAt","updatedAt")
      VALUES (gen_random_uuid()::text,'SYN-GOLD-1','Synthetic Gold Member','Father','35202-1112223-9','1990-01-01','male','O+','synthetic-gold@example.invalid','03000000888','03000000888','Road','Faisalabad','Faisalabad','Punjab','Other','Other','ordinary','male','approved',now(),now())""")
    assert request(api,"POST","/api/__proxy__businesses__admin",boss,listing("two",memberNo="NOT-A-MEMBER")).status==409
    inside=response_ok(request(api,"POST","/api/__proxy__businesses__admin",boss,listing("two",memberNo="syn-gold-1"))); assert queued(inside["id"])[0]==10000
    response_ok(request(api,"PUT","/api/__proxy__businesses/"+inside["id"],boss,{"paymentSenderName":"Synthetic Payer"}) if request(api,"GET","/api/__proxy__businesses/"+inside["id"]+"/audit",boss).status==200 else request(api,"PUT","/api/__proxy__businesses__"+inside["id"],boss,{"paymentSenderName":"Synthetic Payer"}))
    assert queued(inside["id"])[0]==10000,"editing a listing keeps its price group"
    plain=response_ok(request(api,"POST","/api/__proxy__businesses__submit",data=listing("plain",sponsorshipPackage="basic")))
    links="facebook.com/synthetic-shop, https://evil.invalid/x"
    for b in (plain,inside): sql(f"""UPDATE "Business" SET status='approved',"socialLinks"='{links}' WHERE id='{b["id"]}'""")
    shown={b["id"]:b for b in response_ok(request(api,"GET","/api/__proxy__businesses__published?limit=50"))["businesses"]}
    assert (shown[plain["id"]]["socialLinks"],shown[inside["id"]]["socialLinks"])==("",links) and list(shown).index(inside["id"])<list(shown).index(plain["id"]),"the package decides place and social links"
    context,page=new_page(browser,390,boss,"super_admin"); errors=[]; page.on("pageerror",lambda e:errors.append(str(e)))
    open_route(page,"/admin/settings?part=social"); page.get_by_role("button",name="Add social media").click(timeout=15000)
    row=page.locator(".sc-item").last; row.get_by_role("combobox").select_option("YouTube"); row.get_by_role("textbox",name="Link of").fill("https://www.youtube.com/")
    page.get_by_role("button",name="Save to website").click(); expect(page.get_by_text("Paste the link of the Anjuman's own page")).to_be_visible()
    row.get_by_role("textbox",name="Link of").fill("https://www.youtube.com/@synthetic-anjuman"); page.get_by_role("button",name="Save to website").click(); expect(page.get_by_text("Saved. The website shows it now.")).to_be_visible(timeout=10000)
    page.get_by_role("button",name="Interviews",exact=True).click(); page.get_by_role("button",name="Add interview").click()
    page.get_by_role("textbox",name="Name of the person").fill("Synthetic Personality"); page.get_by_role("textbox",name="YouTube video link").fill("https://youtu.be/abcdefghijk"); expect(page.get_by_text("Video found.")).to_be_visible()
    page.get_by_role("button",name="Save to website").click(); expect(page.get_by_text("Saved. The website shows it now.")).to_be_visible(timeout=10000)
    page.get_by_role("button",name="Overseas chapters",exact=True).click(); page.get_by_role("button",name="Add Chapter").click(); page.get_by_role("combobox",name="Country").select_option("gb"); expect(page.get_by_role("img",name="Flag of United Kingdom")).to_be_visible()
    context.close()
    context,page=new_page(browser,390); page.on("pageerror",lambda e:errors.append(str(e)))
    open_route(page,"/interviews"); expect(page.get_by_role("heading",name="Synthetic Personality")).to_be_visible(timeout=15000); expect(page.locator('a[href="https://www.youtube.com/@synthetic-anjuman"]').first).to_be_attached()
    assert "VideoObject" in page.locator("#interviews-jsonld").text_content()
    expect(page.get_by_role("heading",name="Our sponsors")).to_be_visible(); open_route(page,"/business")
    expect(page.locator('a[href="https://facebook.com/synthetic-shop"]')).to_have_count(1,timeout=15000); expect(page.locator('a[href*="evil.invalid"]')).to_have_count(0); expect(page.locator(".biz-card").get_by_text("Approved Business",exact=True)).to_have_count(1)
    expect(page.locator("#packages")).to_contain_text("Members save Rs. 20,000 every year",timeout=15000); assert page.evaluate("document.documentElement.scrollWidth")<=390
    open_route(page,"/business/submit"); page.get_by_role("radio",name="Synthetic Gold").click(timeout=15000); expect(page.get_by_text("Please pay Rs. 30,000 for Synthetic Gold, non-member price.")).to_be_visible()
    open_route(page,"/members"); expect(page.get_by_role("heading",name="What a member saves")).to_be_visible(timeout=15000)
    context.close(); assert not errors,errors
    visit=lambda path,agent="Mozilla/5.0 (Linux; Android 14) Mobile",**x: api.post("/api/visits",data={"path":path,**x},headers={"User-Agent":agent,"X-Vercel-IP-Country":"PK"})
    before=response_ok(request(api,"GET","/api/visits?days=7",boss))
    assert visit("/about",newToday=True,entry=True,referrer="https://www.google.com/").status==204; visit("/rishta/PRIVATE-1"); visit("/admin/finance"); visit("/about",agent="Googlebot/2.1")
    after=response_ok(request(api,"GET","/api/visits?days=7",boss)); assert (after["all"]["views"]-before["all"]["views"],after["all"]["visitors"]-before["all"]["visitors"])==(2,1)
    assert {"Google"}<={x["name"] for x in after["sources"]} and {"PK"}<={x["name"] for x in after["countries"]} and "PRIVATE" not in json.dumps(after)
    assert request(api,"GET","/api/visits").status==401


def test_business_profile_card_and_coupons(browser, api, tokens):
    """GOV-03/04/05/07/14: history, card, coupons and their public pages; the package and the dates decide what is open."""
    boss,sec=tokens["super_admin"],tokens["finance_secretary"]; response_ok(request(api,"GET","/api/settings"))
    def shop(name,package,**x):
        b=response_ok(request(api,"POST","/api/__proxy__businesses__submit",data={"businessName":name,"ownerName":"Synthetic Owner","category":"Other trade","city":"Faisalabad","address":"Synthetic Road 1","phone":"03001234567","sponsorshipPackage":package,"paymentProofUrl":"/uploads/synthetic-proof.png",**x}))
        return b["id"]
    best=shop("Synthetic Coupon House","vip",establishedYear=1998,history="Synthetic history of the house",logoUrl="/uploads/synthetic-logo.png",iconUrl="/uploads/synthetic-icon.png"); plain=shop("Synthetic Plain Stall","basic")
    slug=lambda name,i: name.lower().replace(" ","-")+"-"+i.replace("-","")[:8]; page_of=lambda s: request(api,"GET","/api/__proxy__businesses__profile__"+s)
    assert page_of(slug("Synthetic Coupon House",best)).status==404,"a waiting business has no public page"
    sql(f"""UPDATE "Business" SET status='approved' WHERE id IN ('{best}','{plain}')""")
    seen=response_ok(page_of(slug("Synthetic Coupon House",best)))["business"]; assert (seen["establishedYear"],seen["history"])==(1998,"Synthetic history of the house") and not {"paymentProofUrl","adminNote","paymentStatus"}&set(seen)
    assert seen["iconUrl"]=="/uploads/synthetic-icon.png"; change=lambda **x: response_ok(request(api,"PUT","/api/__proxy__businesses__"+best,boss,x))
    change(city="Faisalabad"); assert response_ok(page_of(slug("Synthetic Coupon House",best)))["business"]["iconUrl"]=="/uploads/synthetic-icon.png","an edit keeps the icon"
    change(iconUrl=None); after=response_ok(page_of(slug("Synthetic Coupon House",best)))["business"]; assert after["iconUrl"] is None and after["history"]=="Synthetic history of the house"
    today=sql("SELECT to_char(now() AT TIME ZONE 'Asia/Karachi','YYYY-MM-DD')").strip(); year=int(today[:4])
    coupon={"discount":"10% off","title":"All synthetic goods","terms":"One for each family","membersOnly":True,"popup":True,"startsOn":today,"endsOn":f"{year+1}-01-31","active":True}
    put=lambda t,b,c,i="": request(api,"PUT" if i else "POST",f"/api/__proxy__businesses__{b}__coupons"+(f"__{i}" if i else ""),t,c)
    assert put(None,best,coupon).status==401 and put(sec,best,coupon).status==403; assert put(boss,plain,coupon).status==409,"Basic has no coupons"
    assert put(boss,best,{**coupon,"endsOn":"2020-01-01"}).status==400 and put(boss,best,{**coupon,"endsOn":f"{year+1}-02-31"}).status==400
    made=response_ok(put(boss,best,coupon)); code=made["code"]; offers=lambda: [o["code"] for o in response_ok(request(api,"GET","/api/__proxy__businesses__offers"))["offers"]]; one=lambda: response_ok(request(api,"GET","/api/__proxy__businesses__offer__"+code.lower()))["offer"]
    assert code in offers() and one()["state"]=="open" and "id" not in one()
    context,page=new_page(browser,390); open_route(page,"/"); expect(page.get_by_role("dialog").get_by_role("link",name="All synthetic goods")).to_be_visible(timeout=15000); open_route(page,"/about"); page.wait_for_timeout(1000); expect(page.get_by_role("dialog")).to_have_count(0); context.close()
    coupon["popup"]=False
    assert request(api,"GET","/api/__proxy__businesses__offer__AEA-ZZZZZZ").status==404
    preview=request(api,"GET","/api/share-preview?target=/offer/"+code).text(); assert "10% off at Synthetic Coupon House" in preview
    later={**coupon,"startsOn":f"{year+1}-01-01"}; response_ok(put(boss,best,later,made["id"])); assert one()["state"]=="not_started" and code not in offers()
    response_ok(put(boss,best,{**coupon,"active":False},made["id"])); assert one()["state"]=="closed" and code not in offers()
    response_ok(put(boss,best,coupon,made["id"])); sql(f"""UPDATE "Business" SET "sponsorshipPackage"='basic' WHERE id='{best}'"""); assert one()["state"]=="closed" and code not in offers(),"the package decides"
    sql(f"""UPDATE "Business" SET "sponsorshipPackage"='vip' WHERE id='{best}'"""); assert int(sql(f"""SELECT count(*) FROM "BusinessAuditLog" WHERE "businessId"='{best}' AND action IN ('coupon_created','coupon_changed')"""))==4
    errors=[]; context,page=new_page(browser,390,boss,"super_admin"); page.on("pageerror",lambda e:errors.append(str(e)))
    open_route(page,"/admin/businesses"); page.get_by_role("button",name="approved").first.click(timeout=15000); page.get_by_role("row",name="Synthetic Coupon House").get_by_role("button",name="Card and coupons").click()
    page.get_by_role("button",name="Add coupon").click(); page.get_by_role("textbox",name="Discount").fill("Rs. 500 off"); page.get_by_role("textbox",name="On what").fill("Synthetic second coupon"); page.get_by_role("button",name="Save coupon").click()
    expect(page.get_by_role("img",name="Synthetic second coupon")).to_be_visible(timeout=10000)
    with page.expect_download() as saved: page.locator("li").filter(has_text="Synthetic second coupon").get_by_role("button",name="Save picture").click()
    assert saved.value.suggested_filename.startswith("AEA-"); context.close()
    context,page=new_page(browser,390); page.on("pageerror",lambda e:errors.append(str(e)))
    open_route(page,"/business"); page.locator(".biz-card").get_by_role("link",name="Synthetic Coupon House",exact=True).click(timeout=15000); expect(page.get_by_role("heading",name="History")).to_be_visible(timeout=15000); expect(page.get_by_role("img",name="Business card of Synthetic Coupon House")).to_be_visible()
    assert page.locator('meta[name="robots"]').get_attribute("content")=="index, follow" and "LocalBusiness" in page.locator("#record-jsonld").text_content() and page.evaluate("document.documentElement.scrollWidth")<=390
    open_route(page,"/offer/"+code); expect(page.get_by_text("This coupon is open today")).to_be_visible(timeout=15000); assert page.evaluate("document.documentElement.scrollWidth")<=390
    open_route(page,"/updates?section=offers"); expect(page.get_by_text("All synthetic goods")).to_be_visible(timeout=15000)
    context.close(); assert not errors,errors


def test_coupon_numbers_work_once_and_coupons_can_be_deleted(browser, api, tokens):
    """GOV-03/05/07/09: one person gets one number, only the shop or the office closes it, a used number stays closed for ever."""
    from concurrent.futures import ThreadPoolExecutor
    boss,sec=tokens["super_admin"],tokens["finance_secretary"]; P="/api/__proxy__coupons__"; B="/api/__proxy__businesses__"
    owner,other,member,guest=[candidate_session(api,f"synthetic.coupon.{n}@example.invalid") for n in ("owner","rival","member","guest")]; mail="synthetic.coupon.member@example.invalid"
    sql(f"""INSERT INTO "Member"(id,"memberNo","fullName","fatherName",cnic,dob,gender,"bloodGroup",email,phone,whatsapp,address,city,district,province,occupation,education,"membershipType","memberCell",status,"authUserId","createdAt","updatedAt")
      SELECT gen_random_uuid(),'SYN-COUPON-1','Synthetic Coupon Member','Father','99999-7654399-1','1980-01-01','male','O+','{mail}','03007654399','03007654399','Road 1','Faisalabad','Faisalabad','Punjab','Trader','BA','life','General','approved',id,now(),now() FROM "AuthUser" WHERE email='{mail}'""")
    form=lambda name:{"businessName":name,"ownerName":"Synthetic Owner","category":"Textiles and Clothing","city":"Faisalabad","address":"Synthetic Road 1","phone":"03001234567","sponsorshipPackage":"vip","paymentProofUrl":""}
    shop,rival=[response_ok(request(api,"POST",B+"submit",t,{**form(n),"paymentProofUrl":"/uploads/synthetic-proof.png"}))["id"] for t,n in ((owner,"Synthetic Number House"),(other,"Synthetic Rival House"))]
    sql(f"""UPDATE "Business" SET status='approved' WHERE id IN ('{shop}','{rival}')"""); day=lambda n: sql(f"SELECT to_char(now() AT TIME ZONE 'Asia/Karachi' + interval '{n} day','YYYY-MM-DD')").strip()
    offer=lambda **x:{"discount":"15% off","title":"Synthetic number goods","terms":"","membersOnly":True,"popup":False,"startsOn":day(0),"endsOn":day(20),"active":True,**x}
    make=lambda b,**x: response_ok(request(api,"POST",f"{B}{b}__coupons",boss,offer(**x))); a,free,wrong=make(shop),make(shop,membersOnly=False,title="Synthetic open goods"),make(shop,title="Synthetic mistake")
    get=lambda t,c: request(api,"POST",f"{P}mine__{c['code']}",t); look=lambda t,n: request(api,"GET",f"{P}number__{n}",t); use=lambda t,n: request(api,"POST",f"{P}number__{n}__use",t,{})
    assert get(None,a).status==401 and get(guest,a).status==403 and get(boss,a).status==403,"members only"
    first=response_ok(get(member,a))["ticket"]; n=first["serial"]; assert re.fullmatch(r"AEA-[A-Z0-9]{6}-0001-[A-Z0-9]{4}",n) and first["holderName"]=="Synthetic Coupon Member"
    assert response_ok(get(member,a))["ticket"]["serial"]==n and response_ok(request(api,"GET",f"{P}mine__{a['code']}",member))["ticket"]["serial"]==n,"one person, one number"
    seen=response_ok(look(None,n.lower().replace("-","")))["ticket"]; assert seen["state"]=="open" and "holderName" not in seen and seen["canUse"] is False
    assert response_ok(look(owner,n))["ticket"]["canUse"] is True and "holderName" not in response_ok(look(other,n))["ticket"]
    assert use(None,n).status==401 and use(member,n).status==403 and use(other,n).status==403 and look(None,n[:-1]+("A" if n[-1]!="A" else "B")).status==404
    # Two phones press at the same moment: only one closes it.
    head={"Authorization":"Bearer "+owner,"Content-Type":"application/json"}
    import urllib.request, urllib.error
    def press(_):
        try: return urllib.request.urlopen(urllib.request.Request(f"{BASE}{P}number__{n}__use",data=b"{}",headers=head,method="POST")).status
        except urllib.error.HTTPError as e: return e.code
    with ThreadPoolExecutor(6) as pool: codes=sorted(pool.map(press,range(6)))
    assert codes==[200]+[409]*5,codes
    again=response_ok(look(None,n))["ticket"]; assert again["state"]=="used" and again["usedAt"] and "Already used" in use(owner,n).json()["error"]
    assert response_ok(get(member,a))["ticket"]["state"]=="used","a used number is not replaced by a new one"
    # The counter: a member by number, a guest by mobile, and never two numbers for one person.
    desk=lambda t,b,side="desk": request(api,"GET",f"{P}{side}__{b}",t); give=lambda t,b,c,who,side="desk": request(api,"POST",f"{P}{side}__{b}__give",t,{"code":c["code"],"who":who})
    assert desk(None,shop).status==401 and desk(other,shop).status==404 and desk(sec,shop,"office").status==403 and desk(owner,shop,"office").status in (401,403)
    assert response_ok(give(owner,shop,a,"syn-coupon-1"))["ticket"]["serial"]==n and give(owner,shop,a,"03001112233").status==400 and give(other,rival,a,"SYN-COUPON-1").status==404
    one=response_ok(give(owner,shop,free,"0300 1112233"))["ticket"]; assert response_ok(give(boss,shop,free,"+923001112233","office"))["ticket"]["serial"]==one["serial"] and give(owner,shop,free,"12").status==400
    two=response_ok(get(guest,free))["ticket"]; assert two["number"]==2 and "***@" in two["holderName"]
    assert request(api,"GET",f"{P}desk__{rival}__number__{two['serial']}",other).status==409,"another shop cannot check it at its desk"
    assert response_ok(request(api,"POST",f"{P}office__{shop}__number__{two['serial']}__use",boss,{}))["ticket"]["state"]=="used"
    view=response_ok(desk(owner,shop)); count={c["code"]:(c["given"],c["used"]) for c in view["coupons"]}; assert count[a["code"]]==(1,1) and count[free["code"]]==(2,1) and len(view["tickets"])==3
    # The database itself keeps a used number.
    for bad in (f"""UPDATE "CouponTicket" SET "usedAt"=NULL,"usedAtDesk"=NULL WHERE serial='{n}'""",f"""DELETE FROM "CouponTicket" WHERE serial='{n}'"""):
        with pytest.raises(Exception): sql(bad)
    # Delete: a mistake goes away with its unused numbers; a used coupon can only be closed.
    drop=lambda t,b,c: request(api,"DELETE",f"{B}{b}__coupons__{c['id']}",t); spare=response_ok(get(member,wrong))["ticket"]["serial"]
    assert drop(None,shop,wrong).status==401 and drop(sec,shop,wrong).status==403 and drop(boss,rival,wrong).status==404 and drop(boss,shop,a).status==409
    response_ok(drop(boss,shop,wrong)); assert look(None,spare).status==404 and request(api,"GET",f"{B}offer__{wrong['code']}").status==404 and int(sql(f"""SELECT count(*) FROM "BusinessAuditLog" WHERE "businessId"='{shop}' AND action='coupon_deleted'"""))==1
    response_ok(request(api,"PUT",f"{B}{shop}__coupons__{free['id']}",boss,offer(membersOnly=False,title="Synthetic open goods",active=False))); assert response_ok(look(owner,one["serial"]))["ticket"]["state"]=="closed" and use(owner,one["serial"]).status==409 and response_ok(get(guest,make(shop,membersOnly=False,title="Synthetic second open")))["ticket"]["number"]==1
    # On the screen: the customer gets the picture, the shop scans and closes, the office deletes.
    errors=[]; shown=make(shop,title="Synthetic screen goods")
    context,page=new_page(browser,390); page.on("pageerror",lambda e:errors.append(str(e))); context.add_init_script(f"localStorage.setItem('araian_member_token','{member}')")
    open_route(page,"/offer/"+shown["code"]); page.get_by_role("button",name="Get my coupon").click(timeout=15000); pic=page.get_by_role("img",name="Coupon number AEA-"); expect(pic).to_be_visible(timeout=15000); number=pic.get_attribute("aria-label").split(":")[0].split()[-1]
    assert page.evaluate("document.documentElement.scrollWidth")<=390; context.close()
    context,page=new_page(browser,390); page.on("pageerror",lambda e:errors.append(str(e))); context.add_init_script(f"localStorage.setItem('araian_member_token','{owner}')")
    open_route(page,"/coupon/"+number); expect(page.get_by_text("This number is good")).to_be_visible(timeout=15000); expect(page.get_by_text("Synthetic Coupon Member, member SYN-COUPON-1")).to_be_visible(); page.get_by_role("button",name="Give the discount").click(); expect(page.get_by_text("Done. This number is closed now")).to_be_visible(timeout=15000)
    page.reload(); expect(page.get_by_text("Already used on")).to_be_visible(timeout=15000); assert page.evaluate("document.documentElement.scrollWidth")<=390
    open_route(page,"/business/my-shop"); page.get_by_label("Coupon number").fill(number.lower()); page.get_by_role("button",name="Check",exact=True).click(); expect(page.get_by_text("Do not accept it again")).to_be_visible(timeout=15000); assert page.evaluate("document.documentElement.scrollWidth")<=390; context.close()
    extra=make(shop,title="Synthetic screen mistake"); context,page=new_page(browser,1280,boss,"super_admin"); page.on("pageerror",lambda e:errors.append(str(e))); page.on("dialog",lambda d:d.accept())
    open_route(page,"/admin/businesses"); page.get_by_role("button",name="approved").first.click(timeout=15000); page.get_by_role("row",name="Synthetic Number House").get_by_role("button",name="Card and coupons").click()
    page.get_by_role("button",name="Delete coupon "+extra["code"]).click(timeout=15000); expect(page.get_by_text(extra["code"])).to_have_count(0,timeout=15000); page.get_by_role("button",name="Delete coupon "+shown["code"]).click(); expect(page.get_by_text("already used this coupon")).to_be_visible(timeout=15000)
    context.close(); assert not errors,errors


def test_parts_of_the_website_close_and_open_again(browser, api, tokens):
    """GOV-02/05/09/14: a closed part leaves the menu and answers nobody but the office; it comes back unchanged."""
    boss,sec=tokens["super_admin"],tokens["finance_secretary"]; put=lambda t,k,o: request(api,"PUT","/api/site-parts",t,{"key":k,"open":o}); parts=lambda: response_ok(request(api,"GET","/api/settings"))["parts"]
    G=lambda p,t=None: request(api,"GET","/api/__proxy__"+p,t); person=candidate_session(api,"synthetic.parts@example.invalid")
    assert put(None,"bazaar",False).status==401 and put(sec,"bazaar",False).status==403 and put(person,"bazaar",False).status in (401,403) and put(boss,"members",False).status==400 and put(boss,"bazaar","no").status==400
    rows=lambda: [sql(f'SELECT count(*) FROM "{t}"') for t in ("Business","ShopItem","BusinessCoupon","CouponTicket","Matrimonial")]; before=rows(); errors=[]
    try:
        for k in ("matrimonial","business","coupons","bazaar","services"): assert response_ok(put(boss,k,False))["parts"][k] is False
        assert {parts()[k] for k in ("matrimonial","business","coupons","bazaar","services")}=={False}
        assert response_ok(G("shop__front"))["items"]==[] and response_ok(G("businesses__published?page=1&limit=50"))["businesses"]==[] and response_ok(G("businesses__offers"))["offers"]==[] and response_ok(G("matrimonial__cards"))["cards"]==[] and response_ok(G("service-listings__published"))["listings"]==[]
        for p in ("shop__item__synthetic-12345678","shop__seller","businesses__offer__AEA-ABCDEF","coupons__number__AEA-ABCDEF-0001-ABCD","matrimonial__mine","matrimonial__card__AAF-MAT-ABCDEF12"): r=G(p,person); assert r.status==403 and r.json()["closed"] is True,p
        assert request(api,"POST","/api/__proxy__businesses__submit",data={}).status==403
        assert G("matrimonial",boss).status==200 and G("businesses",boss).status==200 and G("shop__admin",boss).status==200,"the office keeps working"
        context,page=new_page(browser,1280); page.on("pageerror",lambda e:errors.append(str(e)))
        open_route(page,"/"); expect(page.get_by_role("contentinfo").get_by_role("link",name="Overseas Members")).to_be_visible(timeout=15000); page.wait_for_timeout(800)
        for name in ("Araian Bazaar","Business Community","Services Directory","Matrimonial Service"): expect(page.get_by_role("contentinfo").get_by_role("link",name=name)).to_have_count(0)
        for path,name in (("/bazaar","Araian Bazaar"),("/business","Business directory"),("/matrimonial","Matrimonial"),("/services","Services directory"),("/offer/AEA-ABCDEF","Discount coupons")): open_route(page,path); expect(page.get_by_role("heading",name=name+": not open now")).to_be_visible(timeout=15000)
        context.close(); context,page=new_page(browser,390,boss,"super_admin"); page.on("pageerror",lambda e:errors.append(str(e)))
        open_route(page,"/bazaar"); expect(page.get_by_text("Araian Bazaar: closed. Only the office sees this page")).to_be_visible(timeout=15000); expect(page.get_by_role("link",name="Sell something")).to_be_visible()
        open_route(page,"/admin/settings?part=parts"); page.get_by_role("button",name="Open Araian Bazaar").click(timeout=15000); expect(page.get_by_role("button",name="Close Araian Bazaar")).to_be_visible(timeout=15000); assert parts()["bazaar"] is True and page.evaluate("document.documentElement.scrollWidth")<=390; context.close()
    finally:
        for k in ("matrimonial","business","coupons","bazaar","services"): response_ok(put(boss,k,True))
    context,page=new_page(browser,390); page.on("pageerror",lambda e:errors.append(str(e))); open_route(page,"/bazaar"); expect(page.get_by_role("link",name="Sell something")).to_be_visible(timeout=15000); context.close()
    assert rows()==before and int(sql("""SELECT count(*) FROM "GovernanceAuditLog" WHERE module='website_parts'"""))>=10 and not errors,errors


def test_business_doors_on_the_home_page_follow_the_switches(browser, api, tokens):
    """GOV-02/14: the home page has a button for each business part; a closed part loses its button, and the office still works on it."""
    boss=tokens["super_admin"]; put=lambda key,on:response_ok(request(api,"PUT","/api/__proxy__site-parts",boss,{"key":key,"open":on})); before=response_ok(request(api,"GET","/api/settings"))["parts"]
    try:
        for on in (True,False):
            put("bazaar",on); put("coupons",on); context,page=new_page(browser,390)
            open_route(page,"/"); doors=page.get_by_role("navigation",name="Business pages"); expect(doors.get_by_role("link",name="Go to Business directory")).to_be_visible(timeout=20000)
            for name in ("Go to Discount coupons","Go to Araian Bazaar"): expect(doors.get_by_role("link",name=name)).to_have_count(1 if on else 0,timeout=15000)
            assert page.evaluate("document.documentElement.scrollWidth")<=390; context.close()
        assert request(api,"GET","/api/__proxy__shop__admin",boss).status==200
    finally:
        for key in ("bazaar","coupons"): put(key,before[key])


def test_office_accounts_open_only_their_parts(browser, api, tokens):
    """GOV-01/05/09/14: the Super Admin gives each person only the chosen parts, and every change counts at once."""
    boss=tokens["super_admin"]; A=lambda m,p,t,b=None: request(api,m,"/api/__proxy__"+p,t,b); word="Synthetic-Office-2026"; errors=[]
    login=lambda mail,pw=word: request(api,"POST","/api/auth/admin/login",data={"username":mail,"password":pw})
    for t in (tokens["admin"],tokens["finance_secretary"],None): assert A("GET","office-accounts",t).status in (401,403)
    mk=lambda mail,role,access,pw=word: A("POST","office-accounts",boss,{"username":mail,"password":pw,"name":"Synthetic "+mail[:6],"role":role,"access":access})
    assert mk("rishta@example.invalid","admin",{}).status==400 and mk("rishta@example.invalid","admin",{"matrimonial":["see"]},"short").status==400
    # The Super Admin makes the account on a phone.
    context,page=new_page(browser,390,boss,"super_admin"); page.on("pageerror",lambda e:errors.append(str(e)))
    open_route(page,"/admin/users"); page.get_by_role("button",name="Add a person").click(timeout=15000); page.get_by_label("Name and post").fill("Synthetic Rishta Officer"); page.get_by_label("Email for signing in").fill("Rishta@Example.invalid"); page.get_by_label("First password").fill(word)
    page.get_by_role("button",name="Make the account").click(); expect(page.get_by_role("alert")).to_contain_text("at least one power")
    page.get_by_role("button",name="Matrimonial office").click(); page.get_by_role("group",name="Members",exact=True).get_by_role("switch",name="See records, CNIC and saved forms").click();page.get_by_role("group",name="Matrimonial",exact=True).get_by_role("switch",name="Remove files").click(); page.get_by_role("button",name="Make the account").click()
    expect(page.get_by_text("Members: see. Matrimonial: see, correct, approve")).to_be_visible(timeout=15000); assert page.evaluate("document.documentElement.scrollWidth")<=390
    assert mk("rishta@example.invalid","admin",{"content":["see"]}).status==409
    rows=response_ok(A("GET","office-accounts",boss)); me=rows["me"]; acc=next(a for a in rows["accounts"] if a["username"]=="rishta@example.invalid"); rid=acc["id"]; assert acc["access"]=={"matrimonial":["see","edit","approve"],"members":["see"]}
    tok=response_ok(login("rishta@example.invalid"))["token"]
    # The server: own parts work, see-only cannot change, the rest is closed.
    for p in ("matrimonial","members__admin__all","matrimonial-lifecycle?action=status","forms__admin__all"): r=A("GET",p,tok); assert r.status not in (401,403),(p,r.status)
    for p in ("finance__summary","fees","governance__summary","businesses","messages","shop__admin","office-accounts","online-backup","direct-backup"): r=A("GET",p,tok); assert r.status==403,(p,r.status)
    mid="synthetic-office-access-member"
    sql(f"""INSERT INTO "Member"(id,"memberNo","fullName","fatherName",cnic,dob,gender,"bloodGroup",email,phone,whatsapp,address,city,district,province,occupation,education,"membershipType","memberCell",status,"createdAt","updatedAt") VALUES('{mid}','SYN-OFFICE-1','Synthetic Office Member','Synthetic Father','35202-7777777-1',DATE '1980-01-01','male','O+','office.member@example.invalid','03007777777','','Synthetic','Faisalabad','Faisalabad','Punjab','Test','Test','annual','male','pending',now(),now()) ON CONFLICT DO NOTHING""")
    seen=response_ok(A("GET","members?limit=100",tok))["members"]; assert next(m for m in seen if m["id"]==mid)["cnic"]=="35202-7777777-1"; before=sql(f"""SELECT "fullName" FROM "Member" WHERE id='{mid}'""")
    for r in (request(api,"PUT","/api/members/"+mid,tok,{"fullName":"Changed"}),A("PUT","members__"+mid,tok,{"fullName":"Changed"})): assert r.status==403 and "power is off" in r.json()["error"]
    assert sql(f"""SELECT "fullName" FROM "Member" WHERE id='{mid}'""")==before
    assert A("PUT","site-parts",tok,{"key":"bazaar","open":False}).status==403 and A("PUT","settings",tok,{"siteName":"x"}).status==403 and A("POST","content",tok,{"title":"x"}).status==403
    # Each power is a switch of its own: this officer corrects files, but cannot approve, show or remove one.
    fid="00000000-0000-4000-8000-00000000acce"; sql(f"""INSERT INTO "Matrimonial"(id,name,gender,age,city,education,profession,"familyBackground",requirements,contact,status,"createdAt","updatedAt") VALUES('{fid}','Synthetic Power File','male','30','Lahore','MBA','Teacher','','','03000000099','pending',now(),now()) ON CONFLICT DO NOTHING""")
    powers=lambda *on:response_ok(A("PUT","office-accounts__"+rid,boss,{"name":"Synthetic Rishta Officer","role":"admin","access":{"matrimonial":list(on),"members":["see"]},"active":True}))
    stamp=lambda:response_ok(A("GET","matrimonial?id="+fid,boss))["profiles"][0]["updatedAt"]
    powers("see","edit"); response_ok(A("PUT","matrimonial__"+fid,tok,{"city":"Faisalabad","status":"pending","expectedUpdatedAt":stamp()}))
    for m,p,b in (("PATCH","matrimonial__"+fid+"__status",{"status":"rejected","adminNote":"Synthetic no"}),("PUT","matrimonial__"+fid,{"status":"rejected"}),("PUT","matrimonial__"+fid,{"showOnPortal":True}),("DELETE","matrimonial__"+fid,None)): r=A(m,p,tok,b); assert r.status==403 and "power is off" in r.json()["error"],(m,p,r.status)
    powers("see","edit","approve"); response_ok(A("PATCH","matrimonial__"+fid+"__status",tok,{"status":"rejected","adminNote":"Synthetic decision","expectedUpdatedAt":stamp()})); assert A("DELETE","matrimonial__"+fid,tok).status==403
    powers("see","remove"); response_ok(A("DELETE","matrimonial__"+fid,tok)); powers("see","edit","approve")
    # The screens follow.
    c2,p2=new_page(browser,1280,tok,"admin"); p2.on("pageerror",lambda e:errors.append(str(e))); open_route(p2,"/admin"); nav=p2.locator(".admin-sidebar nav"); expect(nav.get_by_text("Matrimonial")).to_be_visible(timeout=15000)
    for name in ("Finance & Accounts","Content Hub","Site Settings","Araian Bazaar","People and access","Governance & Operations"): expect(nav.get_by_text(name)).to_have_count(0,timeout=10000)
    for path in ("/admin/finance","/admin/businesses","/admin/operations","/admin/settings","/admin/content","/admin/bazaar"): open_route(p2,path); expect(p2.get_by_role("heading",name="This part is not in your account")).to_be_visible(timeout=15000)
    open_route(p2,"/admin/members"); expect(p2.get_by_text("You can see this part, but not change it.")).to_be_visible(timeout=15000); open_route(p2,"/admin/matrimonial"); expect(p2.get_by_text("Private Matching Desk").first).to_be_visible(timeout=15000); expect(p2.get_by_text("not change it")).to_have_count(0)
    # A change of rights counts at once, without a new sign-in.
    rights=lambda i,**k: A("PUT","office-accounts__"+i,boss,{"name":"Synthetic Officer","role":"admin","access":{"governance":["see","edit"]},"active":True,**k})
    assert response_ok(rights(rid))["access"]=={"governance":["see","edit"],"members":["see"]} and A("GET","matrimonial",tok).status==403 and A("GET","governance__summary",tok).status==200
    open_route(p2,"/admin/operations"); expect(p2.get_by_role("button",name="Meetings & Minutes").first).to_be_visible(timeout=15000); expect(p2.get_by_role("button",name="Finance Ledger")).to_have_count(0); expect(p2.locator("body")).not_to_contain_text("does not have access"); c2.close()
    # Sign out everywhere, a new password and switching off end the old sign-in.
    time.sleep(1.1); response_ok(A("POST","office-accounts__"+rid+"__sign-out",boss,{})); assert A("GET","governance__summary",tok).status in (401,403) and A("GET","office-accounts__me",tok).status==401; tok=response_ok(login("rishta@example.invalid"))["token"]; assert A("GET","governance__summary",tok).status==200
    time.sleep(1.1); response_ok(A("POST","office-accounts__"+rid+"__password",boss,{"password":word+"-new"})); assert A("GET","governance__summary",tok).status in (401,403) and A("GET","office-accounts__me",tok).status==401 and login("rishta@example.invalid").status==401; tok=response_ok(login("rishta@example.invalid",word+"-new"))["token"]
    page.reload(); page.on("dialog",lambda x:x.accept()); page.get_by_role("button",name="Switch off Synthetic Officer").click(timeout=15000); expect(page.get_by_text("Synthetic Officer is switched off.")).to_be_visible(timeout=15000)
    assert A("GET","governance__summary",tok).status in (401,403) and A("GET","office-accounts__me",tok).status==401 and not any(m.get("cnic") for m in response_ok(A("GET","members?limit=100",tok))["members"]); r=login("rishta@example.invalid",word+"-new"); assert r.status==403 and "switched off" in r.json()["error"].lower(),r.text()
    page.get_by_role("button",name="Switch on Synthetic Officer").click(); expect(page.get_by_text("can sign in again")).to_be_visible(timeout=15000)
    page.get_by_text("Changes of accounts").click(); expect(page.get_by_text("switched off Synthetic Officer").first).to_be_visible(); context.close()
    # Nobody can lock the owner out, and no password or its hash is kept in the history.
    assert rights(me).status==400 and rights(me,role="super_admin",access=None,active=False).status==400 and A("DELETE","office-accounts__"+rid,boss).status in (403,404,405)
    log=sql("""SELECT string_agg(action||' '||coalesce("beforeData"::text,'')||coalesce("afterData"::text,''),' ') FROM "GovernanceAuditLog" WHERE module='office_accounts'"""); assert all(x in log for x in ("office_account_created","office_account_changed","office_account_switched_off","office_password_changed","office_account_signed_out")) and word not in log and "$2" not in log
    for r in ("admin","welfare_manager","finance_secretary"): assert response_ok(A("GET","office-accounts__me",tokens[r]))["access"] is None
    assert A("GET","finance__summary",tokens["admin"]).status==200 and A("GET","matrimonial",tokens["welfare_manager"]).status==200 and not errors,errors


def test_every_post_has_a_code_and_share_tools(browser, api, tokens):
    """GOV-09/14: one short code opens the right public page of a post, album, interview or business; drafts stay closed."""
    boss=tokens["super_admin"]; ids={}
    for n,(title,status) in enumerate([("Synthetic shared post","published"),("انجمن کی مصنوعی خبر","published"),("Synthetic hidden draft","draft")]):
        ids[n]=response_ok(request(api,"POST","/api/content",boss,{"type":"news","title":title,"body":"<p>Synthetic body text for sharing</p>","date":"2026-12-2"+str(n),"category":"General","status":status,"images":["/og/anjuman-share.png"] if n==0 else []}))["id"]
    for t in ("پہلا البم","دوسرا البم"): response_ok(request(api,"POST","/api/media",boss,{"type":"photo","title":t,"date":"2026-12-20","url":"/og/anjuman-share.png","caption":"Synthetic"}))
    go=lambda code: api.get("/api/go?code="+code,max_redirects=0)
    assert go(ids[0][:8]).headers["location"].startswith("/updates/"+ids[0]) and go(ids[0][:4].upper()+"-"+ids[0][4:8]).status==302
    assert go(ids[2][:8]).headers["location"]=="/updates" and go("zzzzzzzz").headers["location"]=="/updates","a draft or a wrong code shows nothing"
    assert "Synthetic shared post" in api.get("/api/share-preview?target=/p/"+ids[0][:8]).text() and "hidden" not in api.get("/api/share-preview?target=/p/"+ids[2][:8]).text()
    errors=[]; context,page=new_page(browser,390); page.on("pageerror",lambda e:errors.append(str(e)))
    open_route(page,"/updates"); expect(page.get_by_role("button",name="Share Synthetic shared post")).to_be_visible(timeout=15000)
    for n,want in ((0,"Save photo"),(1,None)):
        open_route(page,"/p/"+ids[n][:8]); expect(page).to_have_url(re.compile("/updates/"+ids[n]),timeout=15000); box=page.get_by_role("region",name="Share this"); expect(box.get_by_role("img",name="Scan code")).to_be_visible(timeout=15000)
        assert ids[n][:8] in box.get_by_role("link",name="WhatsApp").get_attribute("href") and page.evaluate("document.documentElement.scrollWidth")<=390
        with page.expect_download() as saved: box.get_by_role("button",name="Save picture").click()
        assert saved.value.suggested_filename=="anjuman-"+ids[n][:8]+".png"; expect(box.get_by_role("button",name="Save photo")).to_have_count(1 if want else 0)
    seen=set()
    for t in ("پہلا البم","دوسرا البم"):
        open_route(page,"/media"); page.get_by_role("button",name=t).click(timeout=15000); code=page.get_by_role("img",name="Scan code").get_attribute("aria-label").split()[-1]; seen.add(code)
        page.goto("http://127.0.0.1:43168"+go(code).headers["location"]); expect(page.get_by_role("heading",name=t)).to_be_visible(timeout=15000)
    assert len(seen)==2,"two albums of one day stay apart"
    context.close(); assert not errors,errors


def test_forms_are_saved_once_and_old_fee_proposals_close(browser, api, tokens):
    """GOV-04/05/09: a second press never makes a second record; a refused form can be sent again; older proposals stay as history only."""
    from concurrent.futures import ThreadPoolExecutor
    import urllib.request, urllib.error
    boss=tokens["super_admin"]; shop={"businessName":"Synthetic Double Press","ownerName":"Synthetic Owner","category":"Other trade","city":"Faisalabad","address":"Synthetic Road 1","phone":"03001234567","sponsorshipPackage":"basic","paymentProofUrl":"/uploads/synthetic-proof.png"}
    def post(path,body,token=None):
        r=urllib.request.Request("http://127.0.0.1:43168"+path,data=json.dumps(body).encode(),headers={"Content-Type":"application/json",**({"Authorization":"Bearer "+token} if token else {})},method="POST")
        try: return urllib.request.urlopen(r).status
        except urllib.error.HTTPError as e: return e.code
    with ThreadPoolExecutor(4) as pool: got=sorted(pool.map(lambda _:post("/api/__proxy__businesses__submit",shop),range(4)))
    assert got==[201,409,409,409] and sql("""SELECT count(*) FROM "Business" WHERE "businessName"='Synthetic Double Press'""")=="1"
    assert post("/api/__proxy__businesses__submit",{**shop,"phone":"03001234568"})==201,"a different form is a new form"
    assert [post("/api/__proxy__businesses__submit",{**shop,"phone":"x"}) for _ in range(2)]==[400,400],"a refused form can be corrected and sent again"
    post_news={"type":"news","title":"Synthetic single news","body":"<p>Synthetic body text</p>","date":"2026-12-24","category":"General","status":"draft"}
    assert [post("/api/content",post_news,boss) for _ in range(2)]==[201,409] and post("/api/content",post_news,tokens["admin"])==201,"another person is another sender"
    view=lambda: response_ok(request(api,"GET","/api/fees",boss)); state=view()["matrimonial"]; base=state["active"]["version"]
    propose=lambda n: response_ok(request(api,"POST","/api/fees",boss,{"action":"matrimonial_fee_propose","member":n,"nonMember":15000,"freeFrom":None,"freeUntil":None,"reason":"Synthetic proposal %d"%n,"baseVersion":base}))
    before=sql("""SELECT count(*) FROM "MatrimonialAuditLog" WHERE action='fee_policy_proposed_v1'"""); first=propose(101)["matrimonial"]["pending"]["id"]; last=propose(102)["matrimonial"]["pending"]["id"]
    assert int(sql("""SELECT count(*) FROM "MatrimonialAuditLog" WHERE action='fee_policy_proposed_v1'"""))==int(before)+2,"nothing is removed from the history"
    assert sql(f"""SELECT count(*) FROM "MatrimonialAuditLog" WHERE action='fee_policy_superseded_v1' AND details->>'proposalId'='{first}'""")=="1"
    assert request(api,"POST","/api/fees",tokens["finance_secretary"],{"action":"matrimonial_fee_approve","proposalId":first,"baseVersion":base}).status==409 and view()["matrimonial"]["active"]["version"]==base
    response_ok(request(api,"POST","/api/fees",boss,{"action":"matrimonial_fee_withdraw","proposalId":last,"baseVersion":base,"reason":"Synthetic end"})); assert view()["matrimonial"]["pending"] is None

def test_online_shop_owner_office_and_public_pages(browser, api, tokens):
    """GOV-03/04/05/09/14: the package opens the shop, the owner adds items, the office reviews them, the public sees only approved ones."""
    boss,sec=tokens["super_admin"],tokens["finance_secretary"]; P="/api/__proxy__shop__"
    owner=candidate_session(api,"synthetic.shop.owner@example.invalid"); other=candidate_session(api,"synthetic.other.owner@example.invalid")
    form=lambda name,pkg:{"businessName":name,"ownerName":"Synthetic Owner","category":"Textiles and Clothing","city":"Faisalabad","address":"Synthetic Road 1","phone":"03001234567","whatsapp":"03001234567","sponsorshipPackage":pkg,"paymentProofUrl":"/uploads/synthetic-proof.png"}
    shop=response_ok(request(api,"POST","/api/__proxy__businesses__submit",owner,form("Synthetic Motor House","vip")))["id"]; plain=response_ok(request(api,"POST","/api/__proxy__businesses__submit",other,form("Synthetic Small Stall","basic")))["id"]
    mine=lambda t: response_ok(request(api,"GET",P+"mine",t))["businesses"]; front=lambda: [i["title"] for i in response_ok(request(api,"GET",P+"front"))["items"]]
    assert [b["id"] for b in mine(owner)]==[shop] and mine(owner)[0]["itemsAllowed"]==20 and mine(other)[0]["itemsAllowed"]==0
    pic="/api/files/11111111-1111-4111-8111-111111111111"; item={"title":"Synthetic Corolla 2018","section":"vehicles","price":4250000,"priceNote":"can be discussed","condition":"used","description":"One owner","details":[{"label":"Year","value":"2018"}],"photos":[pic]}
    add=lambda t,b,v: request(api,"POST",f"{P}mine__{b}__items",t,v)
    assert add(None,shop,item).status==401 and add(other,shop,item).status==404 and add(boss,shop,item).status==403,"only the owner"
    assert add(other,plain,item).status==409,"Basic has no shop"
    for bad in ({**item,"photos":[]},{**item,"photos":["https://evil.example/x.png"]},{**item,"price":0},{**item,"section":"weapons"},{**item,"status":"approved"}): assert add(owner,shop,bad).status==400,bad
    made=response_ok(add(owner,shop,item)); assert made["status"]=="pending" and front()==[]
    review=lambda t,i,**v: request(api,"PATCH",f"{P}admin__items__{i}__status",t,v)
    assert review(owner,made["id"],status="approved").status==403 and review(sec,made["id"],status="approved").status==403 and review(boss,made["id"],status="rejected").status==400
    response_ok(review(boss,made["id"],status="approved")); assert front()==[],"the business itself is not approved yet"
    sql(f"""UPDATE "PaymentSubmission" SET status='approved' WHERE "sourceRecordId"='{shop}'""") # Finance has seen the payment
    response_ok(request(api,"PATCH",f"/api/__proxy__businesses__{shop}__status",boss,{"status":"approved","paymentStatus":"received"})); assert front()==["Synthetic Corolla 2018"]
    year=mine(owner)[0]; assert year["startsOn"] and year["endsOn"]>year["startsOn"],"the package year starts with the approval"
    one=lambda: request(api,"GET",P+"item__"+made["slug"]); seen=response_ok(one())["item"]; assert (seen["price"],seen["sold"])==(4250000,False) and not {"phone","whatsapp","address","ownerName"}&set(seen["business"]) and not {"reviewNote","opens","status"}&set(seen)
    code=made["id"][:8]; assert request(api,"GET","/api/go?code="+code).headers["location"]=="/item/"+made["slug"]; assert "Synthetic Corolla 2018" in request(api,"GET","/api/share-preview?target=/item/"+made["slug"]).text()
    quick=lambda t,**v: request(api,"PATCH",f"{P}mine__items__{made['id']}",t,v)
    assert quick(other,price=1).status==404; response_ok(quick(owner,price=4100000)); assert response_ok(one())["item"]["price"]==4100000,"a new price shows at once"
    response_ok(quick(owner,sold=True)); assert front()==[] and response_ok(one())["item"]["sold"]; response_ok(quick(owner,sold=False)); assert front()==["Synthetic Corolla 2018"]
    response_ok(request(api,"PUT",f"{P}mine__items__{made['id']}",owner,{**item,"title":"Synthetic Corolla changed"})); assert front()==[] and one().status==404,"a changed item is reviewed again"
    response_ok(review(boss,made["id"],status="approved")); sql(f"""UPDATE "Business" SET "sponsorshipPackage"='basic' WHERE id='{shop}'"""); assert front()==[],"the package decides"; sql(f"""UPDATE "Business" SET "sponsorshipPackage"='vip' WHERE id='{shop}'""")
    sql(f"""INSERT INTO "ShopItem" ("businessId",title,section,status,photos) SELECT '{shop}','Synthetic filler '||n,'other','pending','["{pic}"]' FROM generate_series(1,18) n""")
    got=[add(owner,shop,{**item,"title":"Synthetic last place 1"}).status,add(owner,shop,{**item,"title":"Synthetic last place 2"}).status]; assert got==[201,409],"twenty places"
    sql(f"""UPDATE "ShopItem" SET status='removed' WHERE title LIKE 'Synthetic filler %'""")
    # The office connects a business to a person, and writes down the work it did.
    account=lambda t,b,**v: request(api,"PUT",f"{P}admin__business__{b}__account",t,{"owner":"","startsOn":None,"endsOn":None,**v})
    assert account(owner,plain,owner="x@example.invalid").status==403 and account(boss,plain,owner="NO-SUCH-MEMBER").status==400 and account(boss,plain,startsOn="2026-12-01",endsOn="2026-01-01").status==400
    response_ok(account(boss,plain,owner="Synthetic.Shop.Owner@example.invalid")); assert {b["id"] for b in mine(owner)}=={shop,plain} and mine(other)==[]
    today=sql("SELECT to_char(now() AT TIME ZONE 'Asia/Karachi','YYYY-MM-DD')"); work=lambda t,**v: request(api,"POST",f"{P}admin__business__{shop}__promotions",t,{"kind":"post","title":"Synthetic post","link":"https://example.invalid/post","doneOn":today,**v})
    assert work(owner).status==403 and work(boss,kind="nothing").status==400 and work(boss,link="javascript:alert(1)").status==400 and work(boss,doneOn="2099-01-01").status==400
    response_ok(work(boss)); assert mine(owner)[0]["promotions"][0]["title"]=="Synthetic post" and [c["done"] for c in mine(owner)[0]["counts"]]==[1]
    actions=set(sql(f"""SELECT DISTINCT action FROM "BusinessAuditLog" WHERE "businessId" IN ('{shop}','{plain}')""").split()); assert {"shop_item_added","shop_item_changed","shop_item_price","shop_item_availability","shop_item_approved","shop_account_changed","promotion_added"}<=actions
    # Companies are counted by day; a bazaar-only package stays out of the directory.
    slug="synthetic-motor-house-"+shop.replace("-","")[:8]; before=mine(owner)[0]["reach"]["month"]
    visitor={"User-Agent":"Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile"}; pace(); api.fetch(BASE+"/api/__proxy__businesses__profile__"+slug,headers=visitor); pace(); assert api.fetch(BASE+P+"contact__"+slug,method="POST",headers=visitor,data={"kind":"whatsapp"}).status==200
    pace(); api.fetch(BASE+"/api/__proxy__businesses__profile__"+slug,headers={"User-Agent":"Googlebot/2.1"}); assert request(api,"POST",P+"contact__"+slug,data={"kind":"name"}).status==400
    after=mine(owner)[0]["reach"]["month"]; assert (after["page"]-before["page"],after["whatsapp"]-before["whatsapp"])==(1,1),"people are counted, robots are not"
    errors=[]
    # The owner on a phone.
    context,page=new_page(browser,390); page.on("pageerror",lambda e:errors.append(str(e))); context.add_init_script("localStorage.setItem('araian_member_token',"+json.dumps(owner)+");")
    open_route(page,"/business/my-shop"); motor=page.get_by_role("region",name="Synthetic Motor House"); motor.get_by_role("button",name="Add item").click(timeout=15000)
    page.get_by_role("combobox",name="What is it?").select_option("clothing"); page.get_by_role("textbox",name="Name",exact=True).fill("Synthetic Lawn Suit"); page.get_by_role("textbox",name="Price in rupees (optional)").fill("4,500"); page.get_by_role("textbox",name="Sizes").fill("S, M, L")
    page.locator("form input[type=file]").set_input_files({"name":"suit.png","mimeType":"image/png","buffer":picture()}); expect(page.get_by_role("button",name="Remove file 1")).to_be_visible(timeout=15000)
    page.get_by_role("button",name="Send for review").click(); expect(page.get_by_text("Saved. The office will look at it")).to_be_visible(timeout=15000); assert page.evaluate("document.documentElement.scrollWidth")<=390; context.close()
    # The office approves it.
    context,page=new_page(browser,1366,boss,"super_admin"); page.on("pageerror",lambda e:errors.append(str(e))); open_route(page,"/admin/bazaar")
    page.locator("#bazaar-office li").filter(has_text="Synthetic Lawn Suit").get_by_role("button",name="Approve",exact=True).click(timeout=15000); expect(page.locator("#bazaar-office li").filter(has_text="Synthetic Lawn Suit")).to_have_count(0,timeout=15000)
    page.get_by_role("button",name="Products of Synthetic Motor House").click(); expect(page.locator("#shop-items").get_by_role("heading",name="Synthetic Lawn Suit")).to_be_visible(timeout=15000); open_route(page,"/admin/businesses")
    page.locator("#shops summary").click(); page.locator("#shops").get_by_role("button",name="Synthetic Motor House").click(); expect(page.get_by_role("link",name="Send this report on WhatsApp")).to_be_visible(timeout=15000); context.close()
    # A buyer.
    for width in (390,1366):
        context,page=new_page(browser,width); page.on("pageerror",lambda e:errors.append(str(e))); open_route(page,"/bazaar")
        page.get_by_role("link",name="Synthetic Lawn Suit").click(timeout=15000); expect(page.get_by_role("heading",name="Synthetic Lawn Suit")).to_be_visible(timeout=15000)
        expect(page.get_by_role("button",name="Message the seller")).to_be_visible(); assert "03001234567" not in page.content() and '"Product"' in page.locator("#record-jsonld").text_content() and page.evaluate("document.documentElement.scrollWidth")<=width; context.close()
    assert not errors,errors

def test_bazaar_members_free_others_pay_and_numbers_stay_private(browser, api, tokens):
    """GOV-03/04/05/09/14: members list free for 60 days, others pay for 3 months through Finance, and only members see a number."""
    boss,sec=tokens["super_admin"],tokens["finance_secretary"]; P="/api/__proxy__shop__"; get=lambda t,p: response_ok(request(api,"GET",P+p,t)); front=lambda: [i["title"] for i in get(None,"front")["items"]]
    terms=get(None,"front")["bazaar"]; assert terms=={"amount":5000,"memberAmount":0,"months":3,"items":5,"memberItems":5,"memberDays":60}
    member=candidate_session(api,"synthetic.bazaar.member@example.invalid"); other=candidate_session(api,"synthetic.bazaar.other@example.invalid"); mail="synthetic.bazaar.member@example.invalid"
    sql(f"""INSERT INTO "Member"(id,"memberNo","fullName","fatherName",cnic,dob,gender,"bloodGroup",email,phone,whatsapp,address,city,district,province,occupation,education,"membershipType","memberCell",status,"authUserId","createdAt","updatedAt")
      SELECT gen_random_uuid(),'SYN-BAZAAR-1','Synthetic Bazaar Member','Father','99999-7654321-1','1980-01-01','male','O+','{mail}','03007654321','03007654321','Road 1','Faisalabad','Faisalabad','Punjab','Trader','BA','life','General','approved',id,now(),now() FROM "AuthUser" WHERE email='{mail}'""")
    details=lambda phone:{"name":"Synthetic Seller","phone":phone,"whatsapp":"","city":"Faisalabad"}; join=lambda t,phone: request(api,"PUT",P+"seller",t,details(phone))
    assert request(api,"GET",P+"seller").status==401 and get(member,"seller")["member"] is True and get(other,"seller")["fee"]==5000
    assert join(other,"12").status==400; a=response_ok(join(member,"03007654321"))["account"]; b=response_ok(join(other,"03009876543"))["account"]; assert response_ok(join(other,"03009876543"))["account"]["id"]==b["id"],"one account for one person"
    pic="/api/files/11111111-1111-4111-8111-111111111111"; item=lambda title:{"title":title,"section":"clothing","price":4500,"priceNote":"","condition":"new","description":"Lawn","details":[],"photos":[pic]}
    add=lambda t,s,v: request(api,"POST",f"{P}mine__{s}__items",t,v); ok=lambda i: response_ok(request(api,"PATCH",f"{P}admin__items__{i}__status",boss,{"status":"approved","note":""}))
    assert add(other,a["id"],item("Synthetic thief")).status==404 and add(member,a["id"],{**item("Synthetic number"),"description":"Call 0300-1234567"}).status==400
    one=response_ok(add(member,a["id"],item("Synthetic free suit"))); two=response_ok(add(other,b["id"],item("Synthetic paid suit"))); assert "Synthetic free suit" in [w["title"] for w in get(boss,"admin")["waiting"]]
    ok(one["id"]); ok(two["id"]); assert "Synthetic free suit" in front() and "Synthetic paid suit" not in front(),"a non-member pays first"
    # Five at one time, and sixty days each.
    for n in range(4): response_ok(add(member,a["id"],item(f"Synthetic suit {n}")))
    assert add(member,a["id"],item("Synthetic sixth")).status==409; ends=[i for i in get(member,"seller")["account"]["items"] if i["id"]==one["id"]][0]["endsOn"]; today="(now() AT TIME ZONE 'Asia/Karachi')::date"; assert ends==sql(f"SELECT ({today}+59)::text")
    sql(f"""UPDATE "ShopItem" SET "endsOn"={today}-1 WHERE id='{one["id"]}'"""); assert "Synthetic free suit" not in front(),"it leaves by itself"
    again=lambda t,i: request(api,"PATCH",f"{P}mine__items__{i}",t,{"again":True}); extra=response_ok(add(member,a["id"],item("Synthetic extra"))); assert again(member,one["id"]).status==409; response_ok(request(api,"DELETE",f"{P}mine__items__{extra['id']}",member)); assert again(other,one["id"]).status==404
    response_ok(again(member,one["id"])); assert "Synthetic free suit" in front()
    # The payment goes through Finance and starts three months.
    pay=lambda t: request(api,"POST",P+"seller__payment",t,{"proofUrl":pic,"method":"","sender":"Synthetic Seller","reference":""}); assert pay(member).status==409,"free for a member"
    assert response_ok(pay(other))["payment"]["status"]=="pending" and pay(other).status==409; sub_id,amount,head=sql(f"""SELECT id,amount,category FROM "PaymentSubmission" WHERE "sourceType"='bazaar' AND "sourceRecordId"='{b["id"]}'""").split("|"); assert (float(amount),head)==(5000,"Araian Bazaar Listing")
    response_ok(request(api,"PATCH",f"/api/__proxy__finance__payment-submissions__{sub_id}__review",boss,{"action":"approve","reviewNote":"Synthetic check"}))
    assert "Synthetic paid suit" in front() and get(other,"seller")["account"]["seller"]["paidUntil"]==sql(f"SELECT ({today}+interval '3 months'-interval '1 day')::date::text")
    sql(f"""UPDATE "BazaarSeller" SET "endsOn"={today}-1 WHERE id='{b["id"]}'"""); assert "Synthetic paid suit" not in front() and request(api,"GET",P+"item__"+two["slug"]).status==404; sql(f"""UPDATE "BazaarSeller" SET "endsOn"={today}+30 WHERE id='{b["id"]}'""")
    # Numbers and messages.
    slug=two["slug"]; shown=lambda t: get(t,"item__"+slug)["item"]["business"]; assert "phone" not in shown(None) and "phone" not in shown(other) and shown(member)["phone"]=="03009876543" and shown(None)["member"] is False
    say=lambda **v: request(api,"POST",f"{P}item__{slug}__message",data={"name":"Synthetic Buyer","phone":"03001112223","message":"Is it available?",**v}); assert say(phone="x").status==400; response_ok(say()); got=get(other,"seller")["account"]["messages"]; assert [(g["name"],g["phone"]) for g in got]==[("Synthetic Buyer","03001112223")] and get(member,"seller")["account"]["messages"]==[]
    assert say(extra="robot").status==400; assert len(get(other,"seller")["account"]["messages"])==1; assert say().status==409,"the same message twice"; codes=[say(message=f"Question {n}").status for n in range(10)]; assert codes[-1]==429 and codes.count(201)==9
    close=lambda t,v: request(api,"PATCH",f"{P}admin__sellers__{b['id']}",t,{"blocked":v}); assert close(sec,True).status==403 and close(other,False).status==403; response_ok(close(boss,True)); assert "Synthetic paid suit" not in front() and add(other,b["id"],item("Synthetic closed")).status==409; response_ok(close(boss,False))
    errors=[]
    for width in (390,1366):
        context,page=new_page(browser,width); page.on("pageerror",lambda e:errors.append(str(e))); open_route(page,"/bazaar"); page.get_by_role("link",name="Synthetic free suit").click(timeout=15000)
        page.get_by_role("button",name="Message the seller").click(); page.get_by_role("textbox",name="Your name").fill("Synthetic Reader"); page.get_by_role("textbox",name="Your mobile number").fill(f"0300222{width:04d}"); page.get_by_role("button",name="Send to the seller").click(); expect(page.get_by_text("Your message was sent")).to_be_visible(timeout=15000)
        assert "03007654321" not in page.content() and page.evaluate("document.documentElement.scrollWidth")<=width; context.close()
        context,page=new_page(browser,width); page.on("pageerror",lambda e:errors.append(str(e))); context.add_init_script("localStorage.setItem('araian_member_token',"+json.dumps(member)+");"); open_route(page,"/bazaar/sell")
        expect(page.get_by_text("Free for you as an Anjuman member")).to_be_visible(timeout=15000); expect(page.get_by_text("Synthetic Reader").first).to_be_visible(); assert page.evaluate("document.documentElement.scrollWidth")<=width
        open_route(page,"/item/"+one["slug"]); expect(page.get_by_role("link",name="Message on WhatsApp")).to_have_attribute("href",re.compile("wa.me/923007654321"),timeout=15000); context.close()
    # The rate list in Admin.
    state=response_ok(request(api,"GET","/api/fees",boss))["membership"]; tier=lambda t:{k:t[k] for k in ("type","name","description","eligibility","amount","currency","frequency","months","onForm","active")}
    body=lambda **m:{"action":"membership_fees_propose","tiers":[tier(t) for t in state["tiers"]],"executiveFee":state["executiveFee"],"bazaar":{**state["bazaar"],**m},"reason":"Synthetic bazaar rate","baseVersion":state["version"]}
    assert request(api,"POST","/api/fees",boss,body(months=0)).status==400 and request(api,"POST","/api/fees",boss,body(memberAmount=9000)).status==400
    waiting=response_ok(request(api,"POST","/api/fees",boss,body(amount=6000)))["membership"]["pending"]; response_ok(request(api,"POST","/api/fees",sec,{"action":"membership_fees_approve","proposalId":waiting["id"],"baseVersion":state["version"]})); assert get(None,"front")["bazaar"]["amount"]==6000 and get(other,"seller")["fee"]==6000
    assert not errors,errors

def test_business_archive_delete_and_categories(browser,api,tokens):
    """GOV-02/03/05/09: archive hides a business everywhere and keeps its records; delete is only for unpaid entries; one category list."""
    boss=tokens["super_admin"];B="/api/__proxy__businesses__";owner=candidate_session(api,"synthetic.archive.owner@example.invalid")
    form=lambda name,cat:{"businessName":name,"ownerName":"Synthetic Owner","category":cat,"city":"Faisalabad","address":"Synthetic Road 1","phone":"03001234567","sponsorshipPackage":"vip","paymentProofUrl":"/uploads/synthetic-proof.png"}
    keep=response_ok(request(api,"POST",B+"submit",owner,form("Synthetic Archive Works","Synthetic Old Category")))["id"];slip=response_ok(request(api,"POST",B+"submit",owner,form("Synthetic Pending Slip","Textiles and Clothing")))["id"]
    junk=response_ok(request(api,"POST",B+"admin",boss,{k:v for k,v in form("Synthetic Wrong Entry","Textiles and Clothing").items() if k!="paymentProofUrl"}))["id"]
    sql(f"""UPDATE "PaymentSubmission" SET status='approved' WHERE "sourceRecordId"='{keep}'""")
    response_ok(request(api,"PATCH",f"{B}{keep}__status",boss,{"status":"approved","paymentStatus":"received"}))
    shown=lambda:"Synthetic Archive Works" in json.dumps(response_ok(request(api,"GET",B+"published?limit=50")))
    slug="synthetic-archive-works-"+keep.replace("-","")[:8];profile=lambda:request(api,"GET",B+"profile__"+slug).status
    move=lambda t,**v:request(api,"PATCH",f"{B}{keep}__archive",t,v)
    assert shown() and profile()==200 and move(owner,archive=True,reason="mine").status in (401,403) and move(boss,archive=True).status==400
    # Categories: rename moves the business, a used one cannot vanish, an old copy of the list is refused.
    C=B+"categories__manage";state=response_ok(request(api,"GET",C,boss));rows=[{"was":r["name"],"name":r["name"]} for r in state["rows"]]
    assert request(api,"GET",C,owner).status in (401,403) and request(api,"PUT",C,tokens["finance_secretary"],{"rows":rows,"baseVersion":state["version"]}).status==403
    assert request(api,"PUT",C,boss,{"rows":[r for r in rows if r["was"]!="Synthetic Old Category"],"baseVersion":state["version"]}).status==409
    new=[{**r,"name":"Synthetic New Category" if r["was"]=="Synthetic Old Category" else r["name"]} for r in rows]
    done=response_ok(request(api,"PUT",C,boss,{"rows":new,"baseVersion":state["version"]}));assert done["moved"]==1
    assert "Synthetic New Category" in response_ok(request(api,"GET",B+"categories"))["categories"] and sql(f"SELECT category FROM \"Business\" WHERE id='{keep}'")=="Synthetic New Category"
    assert request(api,"PUT",C,boss,{"rows":new,"baseVersion":state["version"]}).status==409
    ctx,page=new_page(browser,390,boss,"super_admin");page.on("dialog",lambda d:d.accept());errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    try:
        open_route(page,"/admin/businesses")
        page.locator("tr",has_text="Synthetic Archive Works").get_by_role("button",name="Archive or delete").click(timeout=30000)
        expect(page.get_by_text("cannot be deleted")).to_be_visible();expect(page.get_by_role("button",name="Delete for ever")).to_have_count(0)
        page.get_by_placeholder(re.compile("For example: closed")).fill("Synthetic closed");page.get_by_role("button",name="Archive",exact=True).click()
        expect(page.get_by_text("in the archive")).to_be_visible(timeout=30000)
        assert not shown() and profile()==404
        page.get_by_role("button",name=re.compile("^Archive *[0-9]+$")).click()
        page.locator("tr",has_text="Synthetic Archive Works").get_by_role("button",name="Restore").click()
        expect(page.get_by_text("The business is back")).to_be_visible(timeout=30000)
        assert shown() and profile()==200
        page.get_by_role("button",name=re.compile("^All Businesses")).click()
        page.locator("tr",has_text="Synthetic Wrong Entry").get_by_role("button",name="Archive or delete").click();page.get_by_role("button",name="Delete for ever").click()
        expect(page.get_by_text("Business deleted")).to_be_visible(timeout=30000)
        page.locator("#categories summary").click();assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1");page.screenshot(path="audit-results/business-admin.png",full_page=True)
        assert not errors
    finally:
        ctx.close()
    assert sql(f"SELECT count(*) FROM \"Business\" WHERE id='{junk}'")=="0" and request(api,"DELETE",B+keep,boss).status==409 and request(api,"DELETE",B+slip,boss).status==409
    response_ok(move(boss,archive=True,reason="Synthetic again"));assert request(api,"PATCH",f"{B}{keep}__status",boss,{"status":"approved"}).status==409
    assert {"business_archived","business_restored","category_renamed"}<=set(sql(f"""SELECT DISTINCT action FROM "BusinessAuditLog" WHERE "businessId"='{keep}'""").split())
    assert sql(f"SELECT status FROM \"PaymentSubmission\" WHERE \"sourceRecordId\"='{keep}'")=="approved"

def test_promotion_rate_card_from_admin(api, tokens):
    """GOV-04/05: the rate card and the social media work of a package are saved with the fees and shown from that one record."""
    response_ok(request(api,"GET","/api/settings")); boss=tokens["super_admin"]; state=response_ok(request(api,"GET","/api/fees",boss))["membership"]
    tier=lambda t:{k:t[k] for k in ("type","name","description","eligibility","amount","currency","frequency","months","onForm","active")}; keep=("key","name","amount","memberAmount","benefits","featured","homepage","social","approvedMark","coupons","stars","directory","items","promo","active")
    body=lambda **x:{"action":"membership_fees_propose","tiers":[tier(t) for t in state["tiers"]],"executiveFee":state["executiveFee"],"business":[{k:b[k] for k in keep} for b in state["business"]],"rates":state["rates"],"reason":"Synthetic rate card","baseVersion":state["version"],**x}
    rates=[{**r,"amount":3000,"memberAmount":1500} if r["key"]=="post" else r for r in state["rates"]]
    assert request(api,"POST","/api/fees",boss,body(rates=[{**r,"memberAmount":9000} if r["key"]=="post" else r for r in rates])).status==400
    assert request(api,"POST","/api/fees",boss,body(rates=rates[1:])).status==400,"a kind of work cannot disappear"
    shops=[{**b,"promo":{"post":12},"items":30} if b["key"]=="vip" else b for b in body()["business"]]
    assert request(api,"POST","/api/fees",boss,body(business=[{**shops[0],"promo":{"nothing":1}}]+shops[1:])).status==400
    waiting=response_ok(request(api,"POST","/api/fees",boss,body(rates=rates,business=shops)))["membership"]["pending"]
    sec=response_ok(request(api,"GET","/api/fees",tokens["finance_secretary"]))["membership"]["pending"]; assert sec["canApprove"]
    response_ok(request(api,"POST","/api/fees",tokens["finance_secretary"],{"action":"membership_fees_approve","proposalId":waiting["id"],"baseVersion":state["version"]}))
    seen=response_ok(request(api,"GET","/api/settings")); vip=[b for b in seen["businessPackages"] if b["key"]=="vip"][0]; assert vip["promo"]=={"post":12} and vip["items"]==30 and [r["amount"] for r in seen["promoRates"] if r["key"]=="post"]==[3000]
    only=response_ok(request(api,"GET","/api/fees",boss))["membership"]; shops=[{**{k:b[k] for k in keep},"directory":b["key"]!="premium"} for b in only["business"]]; sql("""INSERT INTO "Business"(id,"businessName","ownerName",category,city,address,phone,whatsapp,email,website,"socialLinks","productsServices","discountOffer",description,"sponsorshipPackage","updatedAt",status) VALUES('44444444-4444-4444-8444-444444444444','Synthetic Bazaar Seller','O','Other','Faisalabad','Road','03001234567','','','','','','','','premium',now(),'approved')""")
    listed=lambda: "Synthetic Bazaar Seller" in [b["businessName"] for b in response_ok(request(api,"GET","/api/__proxy__businesses__published?limit=50"))["businesses"]]; assert listed()
    sent=response_ok(request(api,"POST","/api/fees",boss,body(business=shops,rates=only["rates"],baseVersion=only["version"])))["membership"]["pending"]; response_ok(request(api,"POST","/api/fees",tokens["finance_secretary"],{"action":"membership_fees_approve","proposalId":sent["id"],"baseVersion":only["version"]})); assert not listed(),"a bazaar-only package is not among the companies"
    assert [r["name"] for r in response_ok(request(api,"GET","/api/__proxy__shop__front"))["rates"]]==["Post on all our social media pages"]
