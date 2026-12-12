"""GOV-09/11. Run after build with Playwright and Chromium. No external requests."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
import shutil

target = dict(id="fixture-target", profileCode="Fixture target", gender="female", age="30",
              city="", education="University", profession="Teaching", createdAt="2026-01-01")


def fixture(route):
    url = urlsplit(route.request.url)
    if url.hostname != 'fixture.invalid':
        return route.abort()
    if url.path.startswith('/api/'):
        data = []
        if "members__me" in url.path:
            data = dict(id="member", fullName="Fixture Member", memberNo="TEST", status="approved",
                        membershipType="ordinary", createdAt="2026-01-01")
        if "matrimonial__published" in url.path:
            data = dict(profiles=[target], viewer=dict(requesterProfileId="fixture-own", multipleProfiles=False))
        if "matrimonial__match-requests" in url.path:
            data = dict(id="request", status="pending_admin", target=target)
        if url.path == "/api/homepage":
            data = dict(statistics=dict(approvedMembers=0, menMembers=0, womenMembers=0, lifeMembers=0))
        if "businesses" in url.path:
            data = dict(businesses=[], pagination=dict(total=0,totalPages=0))
        if 'forms__admin__all' in url.path:
            data = dict(items=[dict(id='fixture', formType='membership', status='submitted',
                data=dict(fullName='Fixture Name', occupation='Test Engineer'), completion=100,
                createdAt='2026-01-01', updatedAt='2026-01-02', submittedAt='2026-01-02')], nextCursor=None)
        elif 'custody-summary' in url.path:
            data = dict(rows=[], total=0, unassigned=0)
        elif 'finance__summary' in url.path:
            data = dict(count=0 if url.query else 2, credits=10, debits=2, balance=8, pendingPayments=0)
        return route.fulfill(json=data)
    path = Path('dist', url.path.lstrip('/')).resolve()
    if not path.is_relative_to(Path('dist').resolve()):
        return route.abort()
    route.fulfill(path=path if path.is_file() else 'dist/index.html')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    for width in (375, 1366):
        page = browser.new_page(viewport=dict(width=width, height=812), reduced_motion='reduce')
        page.route('**/*', fixture)
        page.add_init_script("""sessionStorage.araian_admin_role='admin';
            sessionStorage.araian_admin_token = 'test.'+btoa(JSON.stringify({role:'admin',exp:4102444800}))+'.fixture'""")
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto('https://fixture.invalid/admin/forms')
        page.locator('summary:visible', has_text='View form').click(timeout=5000)
        expect(page.locator('dd:visible', has_text='Test Engineer')).to_be_visible()
        page.goto('https://fixture.invalid/admin/finance')
        expect(page.get_by_text('Net movement', exact=False)).to_be_visible()
        page.get_by_label('From (PKT)').fill('2026-01-02')
        expect(page.get_by_text('No posted entries in this period.')).to_be_visible()
        page.goto('https://fixture.invalid/')
        page.wait_for_load_state("networkidle")
        page.get_by_role('button', name='Play slides').click(timeout=5000)
        expect(page.get_by_role('button', name='Pause slides')).to_be_visible()
        page.add_init_script("sessionStorage.clear(); localStorage.araian_member_token='fixture-member'")
        page.goto("https://fixture.invalid/member/portal")
        page.get_by_role("button", name="Matrimonial Directory").click(timeout=5000)
        page.once("dialog", lambda dialog: dialog.accept())
        with page.expect_request("**/api/__proxy__matrimonial__match-requests", timeout=5000) as sent:
            page.get_by_role("button", name="Request Private Match").click(timeout=5000)
        assert sent.value.post_data_json == dict(requesterProfileId="fixture-own", targetProfileId=target["id"])
        assert sent.value.headers["authorization"] == "Bearer fixture-member"
        expect(page.get_by_text("awaiting admin review", exact=False)).to_be_visible()
        assert not errors, errors
        print('PASS', width, 'forms, finance, carousel, member match request')
        page.close()
    browser.close()
