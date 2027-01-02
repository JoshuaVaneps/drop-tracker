# P3 Domain and monitoring

Status: in-progress
Capstones: FE-01
Read: `docs/plan/07-monitoring.md`, `docs/plan/CHANGES.md` (2, 6, 20 to 27), `method/adr/0008-retailer-email-first.md`

## Goal

Given what was known and what was just read, from an email or a page, the tracker decides correctly whether something happened.
Everything else in the product depends on that answer being right, and being the same on every retry.

## Slices, in this order

The ids are not in order because P3-02 and P3-03 were planned before email came first. Ids are never reused.

1. P3-01 typed observations and announcements, normalization and identity
2. P3-04 from an email to an announcement
3. P3-05 announcement rules, and the tables for them
4. P3-02 event rules for product pages
5. P3-03 safe fetching and the fake retailer's adapter

The last two keep website monitoring ready, on fakes only. No retailer's website is contacted.

## Done when

The five slices are done, presentation items are filed, Joshua has passed or waived the assessment, and the remaining
estimates have been redone from actual time spent.
