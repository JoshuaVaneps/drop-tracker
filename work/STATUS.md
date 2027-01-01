# Status

A snapshot, rewritten at each handoff. History is in git.

**Now:** P2 is built. The scope changed on 1 January 2027: Fabletics and Aniqi, by email first (`docs/plan/CHANGES.md`, 20 to 27).

| Item                                         | State                                                                                                                                     |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| P1                                           | Built and merged. Open until Joshua writes "In my own words" and takes the assessment                                                     |
| P2: schema, row-level security, token checks | Built and merged. Open until Joshua writes "In my own words" for each slice, has the row-level security session, and takes the assessment |

**Next:** P3-01, then P3-04. The briefs are `work/P3-01/brief.md` and `work/P3-04/brief.md`.

**Waiting for Joshua**

| Decision                                                                                                                            | Needed before                                | Meanwhile                       |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------- |
| Five to ten real emails from each retailer, saved as `.eml` in `private/mail/`                                                      | The two retailer readers in P3-04            | P3-01, and the rest of P3-04    |
| Is Aniqi the brand described in `docs/sources/aniqi.md`?                                                                            | P3-04                                        | The same                        |
| A Google Cloud project in Personal mode, made from the inbox's own account (ADR 0009)                                               | P4-06                                        | The fake inbox                  |
| Permission to read a retailer's website (`docs/sources/`)                                                                           | Live website monitoring; blocks nothing else | Build against the fake retailer |
| Assessor: Node and AWS tracks, React Router 8, S3 state locking, our reading of "zero high" Checkov findings, approval before apply | P6 for React Router, P11 for the rest        |                                 |
| Capstone program: may the work be public, and must AI help be disclosed?                                                            | Submitting the first capstone                |                                 |
| AWS account, MFA and budget (`docs/infra-approval.md`)                                                                              | P11                                          | Everything runs locally         |

**Known gaps**

- Control from a phone has not been tried yet. Steps: `docs/phone.md`.
- The Codex hooks are tested with sample input, not in a real Codex session. Codex is not installed on this machine.
- Two moderate minimatch advisories are accepted until 2027-01-31 (`docs/dependencies.md`).
