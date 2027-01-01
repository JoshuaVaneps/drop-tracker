# How cloud changes are approved

Nothing here exists yet; it is built in P11. **AWS holds the gate.** A hook, a merge or a GitHub login is not enough to
create anything that costs money.

```text
Pull request: checks, cost estimate, read-only plan
  -> merge to main -> AWS CodePipeline makes a saved plan
  -> STOP: Joshua reviews the plan, cost and expiry in AWS, and approves with MFA
  -> CodeBuild applies that exact plan
```

## Roles

| Role                         | Used by                              | Can                                                    | Cannot                                                                   |
| ---------------------------- | ------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------ |
| `plan`                       | GitHub Actions, short-lived OIDC     | Read and plan                                          | Change anything                                                          |
| `release`                    | GitHub Actions, `main` only          | Push images, start the pipeline                        | Apply or approve                                                         |
| `apply-dev`, `apply-staging` | That environment's CodeBuild project | Change that environment, inside a permissions boundary | Touch the other environment, its own limits, the pipeline or the budgets |
| `migrate`                    | The migration job                    | Run migrations                                         | Manage infrastructure                                                    |
| `approver`                   | Joshua, MFA required                 | Approve or reject                                      | Be used by automation                                                    |

**No AWS credentials where agents run.** No long-lived access keys are created, and none are stored on the laptop. Joshua
does the one-time bootstrap, and every approval, in the AWS console or CloudShell.

## Approving

Before approving, read: the commit, what the plan adds, changes and destroys, the cost per hour and month, and the expiry
date. Write the reason in the approval. An approval nobody answers lapses after 7 days.

Plan text can hold account details, so it stays in AWS. The pull request shows only pass or fail and the number of
resources that change.

## Money and expiry

- Budget alerts at 50, 80 and 100 percent, for actual and forecast spend. At 100 percent, a budget action stops the apply
  roles creating more. Billing data arrives late, so this limits the damage; it is not a hard stop.
- Every environment has `environment.json` with an owner, `expires_at` (7 days ahead by default) and a monthly estimate
  (INFRA-2).
- A daily check emails Joshua about an expired environment and prepares its teardown, which goes through the same approval.
- After a teardown, a script looks for what still bills: load balancers, NAT gateways, IP addresses, volumes, snapshots,
  logs, clusters.

## Changes to CI and the rules

A separate pull request (METHOD-1), read by `security-reviewer`, merged by Joshua. CI judges it with `main`'s copy of the
checks. This is weaker than the AWS gate: anything holding Joshua's GitHub login could still merge.

## To prove in P11

The `plan` and `release` roles are refused when they try to apply or approve; `apply-dev` is refused in staging; an
approval without MFA is refused.
