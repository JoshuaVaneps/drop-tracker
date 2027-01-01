# 0008 Retailer email is the first live source

Status: accepted, 2027-01-01. Rules: SRC-1. Changes sections 0, 1, 7 and 16 of the plan. Extends 0003.

**Decision.** Drop Tracker starts with two retailers, Fabletics and Aniqi, and learns about releases from the marketing emails
Joshua subscribed to, in an inbox used for nothing else. Reading retailer websites stays built, tested against the fake
retailer, and switched off until a retailer's approval is recorded. Nike, Gymshark, YoungLA, New Balance and UGG move to
`docs/plan/FUTURE.md`.

**Why.** The emails are sent to Joshua on purpose, so reading them does not wait for a retailer's permission. They also say what
a product page cannot: that something is coming, and when.

**Rejected.** Website first: permission may be slow or refused, and nothing real would work until then. Email only: an email
never says that one size came back quietly, so the second way in is worth keeping. More retailers now: each has its own email
layouts to learn, and two are enough to prove the design.

**Cost.** We hear only what the retailer chooses to send. Layouts change without notice. Sale emails are loud, and have to be
easy to turn off.
