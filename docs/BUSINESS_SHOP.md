# Business community: shops, promotion and rate card

GOV-03, GOV-04, GOV-05, GOV-07, GOV-09, GOV-14.

- **One record of prices.** Packages (member and non-member price, shop size, yearly promotion) and the promotion rate card are saved with the fees in Settings, Fees. The value shown on a package is worked out from the rate card.
- **Shop.** A package with "items at one time" above 0 opens a shop. The owner uses `/business/my-shop` or the member portal; the office uses Admin, Businesses, Shop and promotion. New and changed items wait for the office. A new price and "sold" show at once.
- **Owner.** A listing sent while signed in belongs to that account. For other listings the office writes the owner's email or member number.
- **Package year.** It starts on the first approval. The office sees what ends within 30 days. Nothing closes by itself.
- **Promotion record.** The office writes down each published post or video with its link; the owner sees the same count.
- **No orders or payments.** Buyers contact the seller by phone or WhatsApp. The Anjuman takes no payment for goods.
- **Tables** (additive): `BusinessAccount`, `ShopItem`, `BusinessPromotion`. Rollback: drop the three tables; the directory works without them.
