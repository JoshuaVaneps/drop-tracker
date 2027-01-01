# P4 Background worker

Status: planned
Capstones: BE-01
Read: `docs/plan/08-worker.md`

A short brief. Write it in full, split into slices, when this milestone is next.

## Goal

Scans run on schedule and alerts survive crashes, restarts and duplicate jobs. The queue can be lost without losing work.

## Build

- P4-01 queues and the recurring schedule
- P4-02 leases, so only one worker commits a scan
- P4-03 one transaction for observations, events and deliveries, plus the repair job
- P4-04 delivery with a fake sender (S02): retries, failures, idempotency

## Not in this milestone

Real email (P8). A live retailer.

## Done when

Stop the worker at each step and restart it: no alert is lost or doubled. SCN-17 to SCN-28 are built.
