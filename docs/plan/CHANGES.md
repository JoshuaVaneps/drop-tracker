# Drop Tracker: changes to the original plan

What differs from Engineering Plan v2.0 (31 December 2026), and why. Where the two disagree, this document wins.
Everything not listed stands: the product rules, data model, all 12 capstones and the final slide deck.

## Corrections: the plan would fail as written

**1. Pin versions instead of installing latest (sections 3, 4).** On 31 December 2026 the plan's install commands pulled a
Prisma 8 command line with a Prisma 7 client, and TypeScript 7, which typescript-eslint does not support. *Change:* Prisma
7.10.1 throughout, TypeScript 6.0, Node 24. ESLint is 10, because 9 is no longer supported; the accessibility plugin is
replaced by a maintained version of it that accepts 10. Upgrades are their own work items.

**2. Prove dependencies before locking them (section 4).** Availability, peers, runtime, vulnerabilities, clean install
and production builds are checked and recorded before the lockfile is committed. *Why:* registry data shows what
should work together, not what does. *Result:* two transitive packages are overridden to fix high-severity
vulnerabilities, and Cheerio (section 7) is replaced by `htmlparser2` and `css-select`, because its older parsers have
known denial-of-service flaws and would read pages we do not control. See `docs/dependencies.md` and ADR 0006.

**3. The repo is public, and GitHub approval does not authorize spending (sections 3, 4, 15).** The plan asks for a
private repo with protected environments, but GitHub offers required reviewers on private repos only on Enterprise, and
branch protection there needs at least Pro. *Change:* a public repo, where both are free, with safeguards for secrets,
personal details, Terraform plans and outside pull requests. The app and its AWS environments stay private. An agent
using your GitHub login could still pass a GitHub approval, so spending needs a manual approval inside AWS; see
changes 10 and 17.

**4. Pod security groups will not work on the cheapest nodes (section 13).** AWS does not support them on any `t` family
instance, the likely pick for a $35 to $100 node budget. *Change:* network policies plus node-level security groups by
default. Price a supported family before P11 if the assessor wants pod-level groups.

**5. The repo cannot start with the listed commands (section 3).** They run Prisma before a schema exists and install
with a frozen lockfile after adding packages. *Change:* a tested setup sequence, and a `doctor` script that names what
is missing.

## Changes to the order of work

**6. Retailer permission no longer blocks the build (sections 7, 16).** The plan starts with Fabletics approval, which
may be slow or refused. *Change:* build against a fake retailer: a small local site that can add products, change
stock, return errors or serve a challenge page on demand. The capstones do not depend on a live source. Fabletics
becomes one adapter added after approval; if refused, the project still finishes. The approval requirement itself is
unchanged and is now enforced by a rule.

**7. A thin working path first, then depth (section 16).** The plan finishes each layer in turn, so web, API, worker
and database first meet around P7. *Change:* P1 connects them with almost no features, so integration problems show up
at the start. Quality checks, accessibility checks and test naming apply from the first feature, and Dockerfiles arrive
with P5. P9 keeps the before/after audit, whose baseline must be recorded **before** improvements begin.

## Changes to the technical approach

**8. "Zero high Checkov findings" needs a testable meaning (section 15).** Checkov filters by severity only with a
platform API key; without one, a "zero high" result proves nothing. *Change:* CI fails on **any** finding. Each
exception is listed in code with a reason. This is stricter than the rubric. Confirm the reading with the assessor.

**9. Reusable Terraform modules from the start (P11, P12).** The plan builds the first environment flat, then refactors
live infrastructure into modules. *Change:* write `network` and `eks` as modules at P11, avoiding a risky state move.

**10. Deployments run in an AWS pipeline that can stop and wait (section 15).** The plan has GitHub trigger CodeBuild
and apply after merge. *Change:* GitHub Actions still tests, plans on pull requests and starts the release. AWS
CodePipeline then pauses for approval, and CodeBuild applies the exact plan that was approved, inside the VPC. The
rubric's "apply on merge" becomes "merge starts it, a person releases it". Confirm this with the assessor.

**11. Two shared packages added (section 3).** `config` validates environment variables in one place. `testing` holds
the fake retailer, sender and token issuer, so fakes cannot leak into production code.

**12. Install dependencies when they are first used (section 4).** *Why:* less to upgrade, and every dependency arrives
with the code that needs it.

## Additions: how agents work here

**13. An operating layer the plan did not have.** Rules with ids that are checked automatically, briefs per work item,
hooks that load the right context, skills for repeated jobs, and a status file carried between sessions. *Why:* a
49-page document is too much to load every session and too easy to drift from. The plan is split by section, and each
brief names the sections it needs.

**14. Works with Claude Code and Codex.** Rules, checks, hooks and skills are shared Node scripts and Markdown, with a
thin adapter per tool. Hooks that only inform fail open; hooks that protect fail closed wherever the tool allows it.
*Why:* you can switch or combine AI providers and keep the safeguards.

**15. Milestones split into slices, with independent review.** P2-01 alone covered the schema, policies, fixtures, roles
and test tokens; each is now its own branch with its own proof. A separate agent reviews each change without seeing the
author's reasoning. *Why:* small changes are easier to finish and review, and there is no second person. It does not
replace your review or the assessor's.

**16. Evidence generated, not remembered.** Test names carry capstone and scenario ids, and the matrix is checked so a
row cannot say `verified` without a commit and a link. Sections 7 and 12 become 32 numbered scenarios in
`work/scenarios.json`, each proved by a named test or marked as not built.

## Additions: control, learning and presentation

**17. Cloud authorization enforced by AWS (sections 13, 15, 16).** Separate roles for planning, releasing, applying per
environment, migrating and approving; no AWS credentials where agents run; budget alerts, expiry dates and a teardown
procedure; a separate review path for CI and rule changes. *Why:* anything holding your GitHub login can get past
hooks and merges. It cannot get past an AWS approval that only you, with MFA, can give.

**18. Learning is a completion requirement.** Every slice has a learning document, and every milestone ends with a short
assessment that you answer yourself. *Why:* the capstones are worth little if you cannot explain them.

**19. Presentation material collected from the first milestone (section 20).** The deck is still last, but its
screenshots, diagrams, decisions and numbers are filed as they happen. *Why:* early states cannot be captured later.

## Considered and kept

- **Two frontends (SPA, then Next).** Extra work, but separate capstones require it. The SPA freezes once tagged.
- **EKS rather than ECS.** Costs more, but the Kubernetes capstone needs a cluster.
- **BullMQ alongside durable database state.** Postgres alone could do this job; the queue stays as the plan's choice.

## Estimates

The 155 to 296 hours assume a person doing the implementation. Agent-led work will change that split, and your review,
approvals and AWS waiting time will not shrink the same way. Learning time (change 18) is extra. Re-estimate from
actual results after P3. The AWS cost ranges are the plan's own and have not been re-priced; that happens before P11.
