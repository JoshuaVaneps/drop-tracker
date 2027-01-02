# P4 Background worker

Status: planned
Capstones: BE-01
Read: `docs/plan/08-worker.md`, `docs/plan/CHANGES.md` (20 to 27), `method/adr/0009-read-only-inbox.md`

A short brief. Write it in full, split into slices, when this milestone is next.

## Goal

Emails are read and alerts are made on schedule, and both survive crashes, restarts and duplicate jobs. The queue can be lost
without losing work.

## Build

- P4-01 queues and the recurring schedule, including a queue for reading mail
- P4-02 leases, so only one worker commits a result
- P4-03 one transaction for announcements or observations, events and deliveries, plus the repair job. Also one alert per person when
  an email and a website tell the same (SCN-43). Each alert joins at most one of the other source, or a second real restock would
  be silent. A person whose rule asks for only one of the two still gets that one
- P4-04 delivery with a fake sender (S02): retries, failures, idempotency
- P4-05 reading the inbox on a schedule, against the fake inbox (S04): what is new since last time, a full read when Gmail has
  forgotten that, limits, and a health state for lost access
- P4-06 the real inbox, read-only, on this machine only, off by default

## Needs Joshua, for P4-06

A Google Cloud project made while signed in as the inbox's account, in Personal mode, with the Gmail API on; the two retailers'
sending domains; and consent in the browser. A guide is written in P4-05. The password is never given to an agent, and the
token stays in `private/`.

## Not in this milestone

Sending real email (P8). A live retailer website.

## Done when

Stop the worker at each step and restart it: no alert is lost or doubled. SCN-17 to SCN-28, SCN-34, SCN-41, SCN-42, SCN-43, SCN-45
and SCN-46 are built. A real announcement from each retailer is in the local database.
