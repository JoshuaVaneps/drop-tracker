# Status

A snapshot, rewritten at each handoff. History is in git.

**Now:** P1, the foundation. Built; closing it waits for Joshua.

| Item                                                  | State                                         |
| ----------------------------------------------------- | --------------------------------------------- |
| P1-01 repo, agent setup, checks, CI, running skeleton | Built. `learning.md` needs Joshua's own words |
| P1 assessment                                         | Not taken                                     |

**Next:** P2-01, the database schema and migrations. Branch `feat/P2-01-schema`; the brief is `work/P2-01/brief.md`.
P2 can start before the P1 assessment is taken, but P1 stays open until it is.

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
