# P5 REST API

Status: planned
Capstones: BE-01, FE-01
Read: `docs/plan/06-backend-next.md`, `docs/plan/11-security.md`

A short brief. Write it in full, split into slices, when this milestone is next.

## Goal

A person can manage their own rules and channels and read their own alerts through a documented API. Nobody can reach another person's data.

## Build

- Routes, validation, errors and paging
- Token checks and roles
- Rate limits, security headers and safe logs
- OpenAPI document and Dockerfiles

## Not in this milestone

Pages. Cognito itself (P13).

## Done when

Supertest runs against real Postgres. Expired, altered and wrong-group tokens are refused. SCN-31 is built.
