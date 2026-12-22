// GOV-02/03/14: WhatsApp numbers, direct links and message choice.
import assert from "node:assert/strict";
import fs from "node:fs";
import * as w from "../src/app/lib/whatsapp.ts";
const cases = { "0300-1234567": "923001234567", "+92 300 1234567": "923001234567", "3001234567": "923001234567", "00923001234567": "923001234567", "+92 0300 1234567": "923001234567", "+44 7700 900123": "447700900123", "+65 8123 4567": "6581234567",
  "041-2612345": null, "4126123456": null, "+92 41 2612345": null, "0300": null, "": null, "0300123456": null };
for (const [k, v] of Object.entries(cases)) assert.equal(w.whatsappNumber(k), v, k);
assert.equal(w.whatsappNumber(null), null);
const text = "Assalam-o-Alaikum & خوش آمدید\nLine 2";
for (const url of [w.whatsappAppUrl("923001234567", text), w.whatsappWebUrl("923001234567", text)]) {
  const q = new URLSearchParams(url.split("?")[1]);
  assert.equal(q.get("phone"), "923001234567"); assert.equal(q.get("text"), text);
}
assert.deepEqual(w.readWhatsappUrl(w.whatsappUniversalUrl("923001234567", text)), { phone: "923001234567", text });
const m = { fullName: "Test", memberNo: "ARA-1", status: "pending", paymentStatus: "pending", membershipBasis: "standard", category: "Lifetime", feePkr: 3000 };
assert.equal(w.feeIsDue(m), true);
assert.equal(w.feeIsDue({ ...m, membershipBasis: "historical" }), false, "historical members are never asked for a fee");
assert.equal(w.feeIsDue({ ...m, status: "approved" }), false);
assert.equal(w.feeIsDue({ ...m, paymentStatus: "submitted" }), false);
assert.match(w.memberFeeMessage(m), /PKR 3,000[\s\S]*not a receipt/);
assert.match(w.memberStatusMessage({ ...m, status: "approved" }), /is approved/);
// Saved numbers must pass through the shared rule; a raw wa.me/03… link never opens a chat.
for (const f of ["src/app/pages/AdminPage.tsx", "src/app/pages/BusinessPage.tsx", "src/app/pages/AdminMemberCenterPage.tsx", "src/app/pages/MemberForgotPasswordPage.tsx", "src/app/components/WhatsAppButton.tsx"])
  assert.ok(!fs.readFileSync(f, "utf8").includes("https://wa.me/"), f + " uses the shared WhatsApp helper");
console.log("whatsapp-links: ok");
