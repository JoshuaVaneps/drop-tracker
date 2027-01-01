# 0010 An announcement is not an observation of stock

Status: accepted, 2027-01-01. Rules: DATA-1, DATA-2. Extends sections 5 and 7 of the plan.

**Decision.** What an email says is stored as an announcement: a drop, a restock or a sale, with a name and sometimes a date. It
has its own event types. It never creates a product and never changes what we know about stock.

- An email source is a source like any other, with the mode `EMAIL`. Schedules, leases, health, rules and deliveries are shared.
- A release date is stored with how exact it is: a time, a day, or unknown, together with the words it came from. Words that could
  mean two dates give "unknown".
- The same release told twice by email updates one announcement. An email and a website count as the same release only when they
  name the same product address or id.

**Why.** "Back in stock" in a subject line names no size and may be over when it is read. Written into the stock records, it would
cause false restock alerts later. Emails rarely carry a stable product id, and guessing one from a title is what section 7
forbids.

**Rejected.** Turning emails into product observations: one path less, and wrong in the way that matters most. Matching an email
and a website by similar names: a wrong match hides an alert, and nobody would notice.

**Cost.** A second kind of record and its screens. Sometimes one release gives two alerts, one from each source.
