# P13 The app on AWS

Status: planned
Capstones: AWS-02, BE-01, DO-01, FE-05
Read: `docs/plan/13-aws.md`, `docs/plan/14-kubernetes.md`, `docs/plan/17-operations.md`

A short brief. Write it in full, split into slices, when this milestone is next.

## Goal

The real app runs on EKS with real sign-in and private data stores.

## Build

- Deploy web, API and worker
- Cognito in place of the test issuer (S03)
- The inbox's token in Secrets Manager, if Joshua wants the real inbox there. The capstones are shown with the fake one
- Migrations, scaling, logs, alarms and a rollback

## Not in this milestone

Leaving environments running without an approved expiry date.

## Done when

Attempts to reach the API and database from the internet fail. SCN-32 is built. Everything is torn down through the pipeline.
