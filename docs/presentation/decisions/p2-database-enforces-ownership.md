# Decision: the database itself keeps people apart

**Chosen:** Postgres row-level security. Each request opens a transaction that names one person, and the database returns
only that person's rows. A query that forgets to ask for "mine" gets nothing extra.

**Rejected:**

- _Filter in the application only._ One forgotten condition shows one person another person's data.
- _A separate database for each person._ Stronger, and every change would have to be made many times.

**Cost:** a transaction and a few short queries for each request, and rules that need their own tests. Those tests use two
people and all seven tables that hold personal rows.
