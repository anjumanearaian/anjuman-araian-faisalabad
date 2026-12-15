# AEA-68 Central administration overview
15 December 2026 | GOV-03/04/09/11/12

One protected Super Admin landing page reuses the existing modules, with direct routes for membership, matrimonial, finance, forms, business, operations, messages, content, media, settings and admin accounts. No duplicate record systems. The dashboard reads server aggregates instead of loading up to 100 private profiles for overview counters. Failures of individual aggregate queries display as unavailable, not zero. Existing module roles and routes are unchanged.

The central notification section reads recorded matrimonial and payment email outcomes over the last 30 days and embeds the existing membership evidence panel on demand. SMTP acceptance is not confirmation of inbox delivery; older and unaudited notifications are not inferred. The dashboard does not send or retry mail. Actual per-case operations remain in the protected source modules. Single-office financial mode remains explicitly controlled by the server configuration; no production settings or records are modified by this change.

Acceptance: verify Super Admin-only endpoint, denied other roles, no private identifiers or recipients in response, counts match fixture rows, missing evidence yields unavailable, mobile and desktop navigation and actual module actions, and recorded email outcome totals. Source regression guards added; independent live browser checks and release approval still required.
