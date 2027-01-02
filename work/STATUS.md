# Status

A snapshot, rewritten at each handoff. History is in git.

**Now:** P3-03, the last slice of P3, is built and waits for its pull request. The scope is Fabletics and Aniqi, by email first (`docs/plan/CHANGES.md`, 20 to 33).

| Item                                         | State                                                                                                                                     |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| P1                                           | Built and merged. Open until Joshua writes "In my own words" and takes the assessment                                                     |
| P2: schema, row-level security, token checks | Built and merged. Open until Joshua writes "In my own words" for each slice, has the row-level security session, and takes the assessment |
| P3: email and page reading, event rules      | Built. Open until P3-03 is merged, Joshua writes "In my own words" for each slice, and the milestone is closed                            |

**Next:** close P3 (presentation items, new estimates, the assessment), then P4. What P3 leaves for it is in the `evidence.md` of each slice.

**Waiting for Joshua**

| Decision                                                                                                                            | Needed before                                | Meanwhile                       |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------- |
| A Google Cloud project in Personal mode, made from the inbox's own account (ADR 0009)                                               | P4-06                                        | The fake inbox                  |
| Permission to read a retailer's website (`docs/sources/`)                                                                           | Live website monitoring; blocks nothing else | Build against the fake retailer |
| A Figma file in Joshua's own account                                                                                                | P6-01, the design of the screens             | Everything up to P5             |
| Assessor: Node and AWS tracks, React Router 8, S3 state locking, our reading of "zero high" Checkov findings, approval before apply | P6 for React Router, P11 for the rest        |                                 |
| Capstone program: may the work be public, and must AI help be disclosed?                                                            | Submitting the first capstone                |                                 |
| AWS account, MFA and budget (`docs/infra-approval.md`)                                                                              | P11                                          | Everything runs locally         |

**Known gaps**

- The mail readers know twelve real emails. None gave a future release date, so the release calendar may be mostly empty.
- The Codex hooks are tested with sample input, not in a real Codex session. Codex is not installed on this machine.
- Two moderate minimatch advisories are accepted until 2027-01-31 (`docs/dependencies.md`).
