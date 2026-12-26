# Companies, Araian Bazaar, promotion and rate card

GOV-03, GOV-04, GOV-05, GOV-07, GOV-09, GOV-14.

- **One record of prices.** Packages (member and non-member price, shop size, yearly promotion) and the promotion rate card are saved with the fees in Settings, Fees. The value shown on a package is worked out from the rate card.
- **Two pages.** `/business` shows companies as brands. `/bazaar` shows products. A package can include both, or only the bazaar ("Company in the business directory" not ticked).
- **Results.** Page openings and presses on Call, WhatsApp and Website are counted per company and day, without any personal detail. The owner sees them in My business; the office can send them as a WhatsApp report.
- **Bazaar.** A package with "products at one time" above 0 opens the bazaar for a business. The owner uses `/business/my-shop` or the member portal; the office uses Admin, Businesses, Results and promotion. New and changed items wait for the office. A new price and "sold" show at once.
- **People without a company** sell from `/bazaar/sell` or the member portal. Approved members list free (5 products, 60 days each, then "Show again"). Others pay Rs. 5,000 for 3 months: the slip goes to the Finance queue, the months start with the approval, and the products leave the website by themselves on the last day. Nothing is deleted. All six numbers are in Settings, Fees, Araian Bazaar.
- **Numbers.** In the bazaar only approved members see a seller's number; the server does not send it to anyone else. Other buyers send a message, which goes to the seller's account and email (at most ten emails a day).
- **Owner.** A listing sent while signed in belongs to that account. For other listings the office writes the owner's email or member number.
- **Package year.** It starts on the first approval. The office sees what ends within 30 days. Nothing closes by itself.
- **Promotion record.** The office writes down each published post or video with its link; the owner sees the same count.
- **No orders or payments.** Buyers contact the seller by message, phone or WhatsApp. The Anjuman takes no payment for goods.
- **Tables** (additive): `BusinessAccount`, `ShopItem`, `BusinessPromotion`, `BusinessReach`, `BazaarSeller`, `ShopMessage`. Rollback: drop the six tables; the directory works without them.

## Archive, delete and categories

- **Archive** (Admin, Business Directory) takes a business off the directory, its page, coupons, short links and the bazaar at once. Payments, history, products and results stay. **Restore** gives it back the status it had. No table changed: `Business.status` = `archived`.
- **Delete for ever** is offered only for an entry without a payment. Any payment record blocks it on the server, and the database itself refuses to delete one.
- **Categories** have one list (`backend/lib/businessCategories.ts`, record in `GovernanceAuditLog`, module `business_categories`). The office adds, renames, joins and removes them; businesses move with a renamed category and each move is in the business audit log.

## Coupon numbers (24 December 2026)

GOV-03, GOV-05, GOV-07, GOV-09.

- The offer has a code (`AEA-F5HFKR`). Each customer gets an own number of it (`AEA-F5HFKR-0007-K7M2`) with its own scan code. The offer picture alone gives no discount.
- **One person, one number.** `CouponTicket` has one row for a member, a signed-in account or a mobile number written at the counter (`UNIQUE (couponId, holderKey)`).
- **Used once.** The shop scans the code, or writes the number in My business, Coupon counter, and closes it. Of several presses at one moment only one succeeds. The trigger `coupon_ticket_guard` refuses any change or deletion of a used number.
- Only the shop of the coupon and the office can close a number. The name of the customer is shown to them and to the customer, to nobody else.
- **Delete** (office) removes a coupon made by mistake, with its unused numbers. After the first use it can only be closed, and its business can only be archived.
- Table (additive): migration `20261224230000_coupon_numbers`. Rollback: drop the table and the function.

## Bazaar as its own part, and closing parts of the website

GOV-02, GOV-05, GOV-14.

- The office works for the bazaar in Admin, Araian Bazaar (`/admin/bazaar`); companies stay in Admin, Businesses.
- Admin, Settings, **Open and close**: matrimonial, business directory, coupons, bazaar and services. A closed part leaves the menu, home page, member portal, link previews and sitemap; the server refuses it (`partGate`). An officer still sees the page, with a line that visitors do not.
- No record changes when a part closes. Each change is one entry in `GovernanceAuditLog`, module `website_parts`; the newest one counts.
- Until the office chooses, the bazaar and the coupons are closed (owner decision, 24 December 2026) and the other parts are open.

## Free packages, the own listing and the logos (GOV-03, GOV-04, GOV-14)

- **Free.** Price 0 in Fees means free. The form then asks for no slip, Finance gets nothing to check, and the office approves the business directly (`paymentStatus` is `not_required`). A later price does not ask an owner again who joined while it was free.
- **The owner's listing.** `GET /businesses/mine` and `PUT /businesses/mine/:id`. A waiting or returned form can be corrected in full and goes back to the office. In an approved listing the owner changes contacts, texts and pictures at once; name, category and package stay with the office. Every change is in the business history, and the office list says when the owner changed something. Replaced files are kept.
- **Logos.** Admin, Settings, Open and close: the pages that show the sponsor logos. The home page, the directory and Interviews are on from the start.
