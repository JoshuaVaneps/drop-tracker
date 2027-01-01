# P8 Email alerts

Status: planned
Capstones: BE-01
Read: `docs/plan/09-notifications.md`

A short brief. Write it in full, split into slices, when this milestone is next.

## Goal

A real alert, from a real announcement, reaches one approved address, once. The address it goes to is not the inbox that is read,
so alerts are never read back as news.

## Build

- Verified recipients and test messages
- Resend behind the same interface as the fake sender
- Delivery history

## Not in this milestone

Any address Joshua has not approved.

## Done when

A real event leads to one email. Retrying it with the provider's idempotency key sends no second one.
