# 0005 AWS, not GitHub, authorizes spending

Status: accepted, 2026-12-31. Rules: INFRA-1, INFRA-2.

**Decision.** Merging starts a pipeline inside AWS, which stops until Joshua approves the exact plan there with MFA. No AWS
credentials exist where agents run.

**Why.** Agents work under Joshua's Windows and GitHub logins, so nothing on the laptop or in GitHub can be the last word on
money.

**Rejected.** Applying on merge: anything that can merge could spend. GitHub's environment approvals: the same login can give them.

**Cost.** Every deployment waits for a person, and there is an extra pipeline to build.
