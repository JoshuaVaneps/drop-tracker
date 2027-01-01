# Status

A snapshot, rewritten at each handoff. History is in git.

**Now:** P3-01 is merged, and P3-04 is next. The scope is Fabletics and Aniqi, by email first (`docs/plan/CHANGES.md`, 20 to 30).

| Item                                         | State                                                                                                                                     |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| P1                                           | Built and merged. Open until Joshua writes "In my own words" and takes the assessment                                                     |
| P2: schema, row-level security, token checks | Built and merged. Open until Joshua writes "In my own words" for each slice, has the row-level security session, and takes the assessment |

**Next:** P3-04. The brief is `work/P3-04/brief.md`.

**Waiting for Joshua**

| Decision                                                                                                                            | Needed before                                | Meanwhile                       |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------- |
| One email from each retailer out of the dedicated Gmail inbox, saved as `.eml` in `private/mail/`. The ten older samples are there  | The sender check against real mail in P3-04  | The rest of P3-04               |
| A Google Cloud project in Personal mode, made from the inbox's own account (ADR 0009)                                               | P4-06                                        | The fake inbox                  |
| Permission to read a retailer's website (`docs/sources/`)                                                                           | Live website monitoring; blocks nothing else | Build against the fake retailer |
| A Figma file in Joshua's own account                                                                                                | P6-01, the design of the screens             | Everything up to P5             |
| Assessor: Node and AWS tracks, React Router 8, S3 state locking, our reading of "zero high" Checkov findings, approval before apply | P6 for React Router, P11 for the rest        |                                 |
| Capstone program: may the work be public, and must AI help be disclosed?                                                            | Submitting the first capstone                |                                 |
| AWS account, MFA and budget (`docs/infra-approval.md`)                                                                              | P11                                          | Everything runs locally         |

**Known gaps**

- Control from a phone has not been tried yet. Steps: `docs/phone.md`.
- The Codex hooks are tested with sample input, not in a real Codex session. Codex is not installed on this machine.
- Two moderate minimatch advisories are accepted until 2027-01-31 (`docs/dependencies.md`).
