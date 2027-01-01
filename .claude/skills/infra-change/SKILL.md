---
name: infra-change
description: Prepare a Terraform, Helm or pipeline change for Joshua's approval, with validation, policy scan, cost and expiry. Never applies anything. Use for any work under infra/ or deploy/.
---
<!-- Generated from method/ by method/sync.mjs. Edit the source, not this copy. -->

# Prepare an infrastructure change

1. Read `docs/infra-approval.md` and the brief. Before P11 there is no AWS account to change.
2. Write the Terraform. Reuse modules. Pin versions. No secret values in arguments or outputs.
3. Run `terraform fmt -check`, `init -backend=false`, `validate`, `tflint` and `checkov`. Any finding fails; an exception goes in code with its reason.
4. Check `infra/environments/<env>/environment.json`: owner, expiry date, monthly estimate (INFRA-2).
5. Work out the cost from the current AWS price list, not from memory, and state the assumptions.
6. Have `security-reviewer` read the change.
7. Hand over: what changes, cost per hour and per month, expiry, how to undo it, and what the reviewer said.

**You never apply, destroy, import or approve, and you never ask for credentials.** Joshua approves in AWS with MFA, and the pipeline applies the plan that was approved. Plan text can hold account details, so it never goes in the repo, a pull request or a CI log.

Local kind clusters are fine: always name the context (`--context kind-...`).
