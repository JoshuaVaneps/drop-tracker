# P11 AWS foundations

Status: planned
Capstones: AWS-01, DO-02
Read: `docs/plan/13-aws.md`, `docs/plan/15-terraform-cicd.md`, `docs/plan/16-backlog.md`

A short brief. Write it in full, split into slices, when this milestone is next.

## Goal

One small workload runs on AWS, created only by Terraform, behind an approval only Joshua can give.

## Build

- Joshua: account, MFA, budget, bootstrap
- State, roles, budget alerts and the approval pipeline
- `network` and `eks` modules
- A first workload, then a teardown

## Not in this milestone

Applying anything from this laptop.

## Done when

The plan and release roles are refused when they try to apply or approve. After teardown, a search finds nothing still billing.
