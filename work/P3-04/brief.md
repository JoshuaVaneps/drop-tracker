# P3-04 From an email to an announcement

Status: in-progress
Capstones: FE-01
Read: `method/adr/0009-read-only-inbox.md`, `method/adr/0010-announcements-are-not-stock.md`, `docs/plan/11-security.md`,
`docs/sources/fabletics.md`, `docs/sources/aniqi.md`

## Goal

A retailer's email goes in, and typed announcements come out, or nothing. Mail from anyone else is never opened, and doubt never
becomes a date.

## Needs Joshua first

Five to ten real emails from each retailer, saved as `.eml` in `private/mail/`, with at least one drop, one sale and one that
announces nothing. Older ones from another inbox of Joshua's are fine for learning the layouts; note their age, since layouts
change. The sender check needs at least one message per retailer from the dedicated inbox, because only Gmail's own signature
result counts. Until they arrive, build everything except the two retailer readers.

## Build

- In `packages/adapters/src/mail/`: a `MailSource` interface (list what is new, get one message) that knows nothing of Gmail.
- The gate: the sender's domain is on the retailer's record, and Gmail's own result for the signature is "pass". A copy of that
  result written by the sender does not count.
- Reading the message with limits on size, parts and nesting, then the HTML with `htmlparser2` (ADR 0006).
- One reader for Fabletics and one for Aniqi, each with its own README, behind a registry like the one for pages.
- Product addresses only through `canonicalAddress`, with the hosts on the retailer's record. Any other link is left out.
- For a sale, as far as the mail says so: how much is taken off, whether that is "up to", and whether it is for members only
  (change 30).
- Dates with `chrono-node`, counted from when the mail arrived, in the time zone the mail names.
- A fake inbox in `packages/testing`, marked `STUB(S04)`, with invented emails; a contract test suite for any later retailer.

Dependencies proved and added (DEP-1): `postal-mime`, `chrono-node`, `htmlparser2`. The plan named `mailparser`; change 24 says why
`postal-mime` replaced it. `css-select` and `domutils` wait for P3-03, the first slice that needs them.

## Prove

| Criterion                                                                      | Test or command                                                              |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| SCN-36, SCN-37, SCN-39, SCN-40, SCN-44, SCN-47 and SCN-50                      | Contract tests against the fake inbox                                        |
| A forged signature result inside the message is not believed                   | `SEC-1` tests                                                                |
| A huge, deeply nested or wrongly encoded mail ends safely, in a limited time   | `ARCH-3` tests                                                               |
| Hidden text, scripts and styles in the HTML do not reach an announcement       | Contract test                                                                |
| A link to another host, or with a tracking code, never reaches an announcement | Contract test                                                                |
| The real samples are read correctly                                            | A local script over `private/mail/`; result in `evidence.md`, without quotes |

## Not in this slice

Connecting to Gmail (P4-05, P4-06). Storing or comparing anything (P3-05). Following a link, even to find the product.

## Done when

The table above passes in CI, and `learning.md` and `evidence.md` are complete. The `security-reviewer` has read the diff.
