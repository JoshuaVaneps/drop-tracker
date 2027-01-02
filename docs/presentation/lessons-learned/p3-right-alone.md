# Lesson: each part was right, and together they lost an alert

One rule says that "out of stock" is believed for two and a half intervals, because older knowledge proves nothing. Another said that after a
failed scan we wait twice as long, to be polite. Both are sensible, and both had tests that passed.

Together they meant this: one failed scan, and the next one came after three intervals. By then the old knowledge had expired, so a size that came
back was stored as in stock and **never announced**. Nothing looked broken.

A reviewer found it by running the parts together over many scans. The first wait is now one interval, and a test takes its times from the
real schedule and not from its author.

One of our fixes for another finding then caused a new problem, which a second look found.

**What to take from it:** test the parts together over time, and check a fix as carefully as the code it repairs.
