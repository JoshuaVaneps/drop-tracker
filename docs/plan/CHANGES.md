# Drop Tracker: changes to the original plan

What differs from Engineering Plan v2.0 (31 December 2026), and why. Changes 20 to 30 are the new scope of 1 January 2027. Where the two disagree, this document wins.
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
becomes one website adapter added after approval; if refused, the project still finishes (see also change 20). The approval requirement itself is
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

## New scope, 1 January 2027

Joshua narrowed the retailers and put email first. All 12 capstones, the architecture, the testing rules, the learning documents
and the final deck stand as they were.

**20. Two retailers, and email before websites (sections 0, 1, 7, 16).** The plan starts with one Fabletics page and names Nike,
New Balance and UGG as next. *Change:* Fabletics and Aniqi, through the emails Joshua subscribed to. Reading websites is still
built and tested, on the fake retailer, and stays off until a retailer's approval is recorded. Other retailers, including
Gymshark and YoungLA, are in [FUTURE.md](FUTURE.md). *Why:* the emails are sent to Joshua, so they need no retailer's permission,
and they announce things before they happen. ADR 0008.

```text
  Email (first)               Website (built, switched off until approved)
  inbox, read-only            approved page
        |                           |
  sender check, mail reader   safe fetch, retailer adapter
        |                           |
  announcements               product observations
        +-------------+-------------+
                      |
        normalize, then compare with what is known
                      |
        PostgreSQL: events, one per real change
                      |
        match rules: retailer, kind, size
                      |
        deliveries: dashboard, email, later web push
```

**21. An announcement is its own kind of fact (sections 5, 7).** *Change:* emails create announcements with their own event types
for a drop, a restock and a sale. They never change a product's stock. *Why:* "back in stock" in a subject line names no size
and may already be over. ADR 0010.

**22. Duplicates are joined only when that is certain (section 7).** *Change:* the same mail read twice, and reminders of the same
release, give one alert. An email and a website are joined only when they name the same product. *Why:* joining by similar names
would sometimes hide a real alert, and nobody would notice. Two alerts are the smaller harm.

**23. Gmail, read-only, asked every few minutes (sections 4, 8, 11).** *Change:* the Gmail API with permission to read only, a
queue for reading mail, and a health state for lost access. Google's push messages are not used. The inbox's address and token
never enter this public repo. ADR 0009.

**24. Four proposed packages, two of them changed (section 4).** `chrono-node` is added in P3-04, and Google's
client in P4-06, each after the usual proof (DEP-1). *Changed:* `@googleapis/gmail` instead of `googleapis`, which is 246 MB
for the same code; and `htmlparser2` with `css-select` instead of Cheerio, for the reason in change 2, which was checked again
on 1 January 2027 and still holds. Also `postal-mime` instead of `mailparser`: it comes from the same makers, needs no other package,
and has its own limits on nesting, parts and header size, which matter for mail from strangers.

**25. New things people can see (sections 6, 9, 10).** A release calendar, a feed that shows announcements beside product
events, and rules by retailer and by kind, so sales can be switched off. They join P5, P6 and P7, whose capstone requirements do
not change.

**26. What email cannot do (section 1).** It does not report every release, and says little about sizes or quiet restocks.
The app says so where it shows an email source, and never calls it live stock. That is why the website path is kept.

**27. Slices and scenarios.** P3 gains P3-04 and P3-05, which come before P3-02 and P3-03. P4 gains P4-05 and P4-06. Scenarios
SCN-33 to SCN-48 say what correct means for email. Hours are not estimated again until P3 is finished.

**28. One result type for every source (section 7).** The plan's `ScanResult` has a field called `observations`. *Change:* it is
called `items`, and the same type carries announcements from an email or products from a page. A price must come with its currency.
An announcement's key is `announcement/<our-id>/<revision>`. *Why:* one shape means one way to check, store and report a reading.
A key made from the name would take next year's "Summer Sale" for this year's.

**29. The screens are designed before they are built (section 10).** The plan goes from a text sketch to code. *Change:* P6 starts
with P6-01: every screen is designed in Figma for phone, laptop and desktop, with Taste Skill for the visual direction, and Joshua
approves it before any screen is built. It comes after P5, so the design uses what the API really returns. *Why:* moving a box in
Figma takes a minute, and the same design then serves both the React app (P6) and the Next.js app (P7). Hours: not in the plan's
estimate.

**30. Only large sales alert (sections 7, 9).** *Change:* a sale leads to an alert only when it takes more than 30% off. The 30% is the
starting value of a setting on the rule. Sales for members (VIPs) count too, and are marked as such. A smaller sale, and one that does
not say how much, are kept and shown, without an alert. A reminder of a filled cart and a personal code are not announcements at all.
*Why:* Joshua's choice on 1 January 2027, after ten real emails: both retailers send cart reminders that read like a sale.

**31. When an email is a reminder (sections 5, 7, 8).** *Change:* the same kind and name from one retailer is the same release for five
days after its first email, or one day after its release date if that is later. Then it is new again. A release gives a second alert only for
a new date that is still ahead, or for a sale that takes off more than ever before. A rule can now watch a whole retailer, or one
monitored page. An email and a website always make their own events, and P4-03 joins them for each person (SCN-43).
*Why:* counted from the last email, a weekly "New arrivals" would be one endless reminder. With a full week, whether the next one is
news would depend on the minute it is sent. A sale that grows from 30% to 50% was too small for an alert the first time. Joining email
and website earlier would hide the news from people who asked for only one of them, and could hide a second real restock.

**32. What counts as evidence on a page (section 7).** *Change:* only a complete scan confirms stock. A partial scan may still show a
new product. A new color is news only when this source has listed other colors of the product in a complete scan before. An empty page is never a
baseline. What a source sees and may not tell is left for the source that may: a partial scan does not store it, and a first scan does
not overwrite confirmed stock. *Why:* the plan says what to do with a partial scan and a second source, and not what happens in
between. Each of these would have given false alerts or hidden real ones.

**33. When a page is believed (section 7).** *Change:* if any page of a listing fails, the whole scan fails. A scan is set aside when it has
fewer entries than the adapter says a healthy listing has, when a price is in another currency, or when most of the last
accepted scan is missing: more than half of its products, or of the colors of the products that are still there, or all of them if there were
fewer than four. "Has it changed?" is asked
only about listings of one page, and again in full after a new parser. Three scans in a row that are set aside pause the source, and so does a
403 at once. Another failure waits one interval, and then twice as long each time. A listing that is never read to its end counts as
degraded. Compressed answers are refused.
*Why:* the plan asks for a check on sudden drops without a number. The same rule also catches a shop that gives its products or colors new
ids, which would otherwise look like a whole new catalog. The first page of a long listing can be unchanged while the second is not. With
a longer first wait, one failure would make every "out of stock" too old, and the next restock would never be told.

## Considered and kept

- **Two frontends (SPA, then Next).** Extra work, but separate capstones require it. The SPA freezes once tagged.
- **EKS rather than ECS.** Costs more, but the Kubernetes capstone needs a cluster.
- **BullMQ alongside durable database state.** Postgres alone could do this job; the queue stays as the plan's choice.

## Estimates

The plan's 155 to 296 hours assume a person doing the implementation. P3 is the first milestone that can be measured, from the times in git:

| Slice | From the previous merge to its evidence |
| --- | --- |
| P3-01 | 29 minutes |
| P3-04 | 50 minutes, without the wait for its library pull request |
| P3-05 | 39 minutes |
| P3-02 | 17 minutes, up to its last fix |
| P3-03 | 38 minutes |

That is about 3 hours of agent work, with reviews and fixes, where the plan says 10 to 20. The whole milestone took about 10 hours from
its first merge to its last, so most of the time was not building.

| What is left | The plan | Now expected |
| --- | --- | --- |
| P4 to P9, local software | 62 to 114 hours | 10 to 35 hours of agent work. One milestone is thin evidence, so the range is wide |
| P6-01, the design in Figma | not in the plan | Not measured. It depends on how many rounds Joshua wants |
| P10 to P15, containers, AWS and the deck | 62 to 120 hours | Kept. Nothing like it has been measured, and AWS has waiting times of its own |
| Joshua's reviews, approvals and learning | extra | Not measured, and likely to decide the end date |

Estimate again after P4, and before P11, together with the AWS cost ranges. Those are the plan's own and have not been re-priced.
