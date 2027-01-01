# 0007 The repo is public

Status: accepted, 2026-12-31. Rules: SEC-1, AUTHOR-1.

**Decision.** The code, its history and its CI logs are public. The app, its data and its cloud accounts are private.

**Why.** It is a portfolio, and branch protection and secret scanning cost nothing on a public repo.

**Rejected.** A private repo: safer by default, but hides the work it exists to show.

**Cost.** Anything pushed is published for good. Personal and account details stay in `private/`, checks look for them, and plan
output never reaches GitHub.
