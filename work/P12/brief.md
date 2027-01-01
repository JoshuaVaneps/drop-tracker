# P12 Terraform and delivery

Status: planned
Capstones: AWS-04, DO-02
Read: `docs/plan/15-terraform-cicd.md`

A short brief. Write it in full, split into slices, when this milestone is next.

## Goal

Dev and staging come from the same modules and change only through the pipeline.

## Build

- Data, identity, delivery and monitoring modules
- Two environments with separate state and roles
- Plan on pull request; approve, then apply, after merge
- Migrations as their own job

## Not in this milestone

Console changes.

## Done when

Checkov reports nothing beyond the listed exceptions. A second writer is locked out of the state.
