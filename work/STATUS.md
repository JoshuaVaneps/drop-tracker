# Status

A snapshot, rewritten at each handoff. History is in git.

**Now:** P2, data and identity.

| Item                                | State                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------- |
| P1                                  | Built and merged. Open until Joshua writes "In my own words" and takes the assessment |
| P2-01 schema and migrations         | Built, on `feat/P2-01-schema`                                                         |
| P2-02 roles and row-level security  | Built, on `feat/P2-02-row-security`, which sits on top of P2-01                       |
| P2-03 test sign-in and token checks | Built, on `feat/P2-03-token-checks`, which sits on top of P2-02                       |

**Next:** merge P2-01, P2-02 and P2-03 in that order, then P3-01. The brief is `work/P3-01/brief.md`.

**Waiting for Joshua**

| Decision                                                                                                                            | Needed before                         | Meanwhile                       |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------- |
| Permission to use Fabletics (`docs/sources/fabletics.md`)                                                                           | A live source; blocks nothing else    | Build against the fake retailer |
| Assessor: Node and AWS tracks, React Router 8, S3 state locking, our reading of "zero high" Checkov findings, approval before apply | P6 for React Router, P11 for the rest |                                 |
| Capstone program: may the work be public, and must AI help be disclosed?                                                            | Submitting the first capstone         |                                 |
| AWS account, MFA and budget (`docs/infra-approval.md`)                                                                              | P11                                   | Everything runs locally         |

**Known gaps**

- Control from a phone has not been tried yet. Steps: `docs/phone.md`.
- The Codex hooks are tested with sample input, not in a real Codex session. Codex is not installed on this machine.
- Two moderate minimatch advisories are accepted until 2027-01-31 (`docs/dependencies.md`).
