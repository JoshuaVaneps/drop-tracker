# Lesson: every test passed, and data could still leak

The tests showed that one person's identity never stayed on a shared database connection. They only tried queries that
finished.

A reviewer tried one that hung. The app gave up after 15 seconds, but the database kept working, and the connection went back
into use **still acting for the last person**. The next query could see that person's rows. Work they had been told had failed
could be saved by someone else's request.

The fix is short: the database stops a slow query after 4 seconds, before the app gives up. The test that proves it failed
first.

**What to take from it:** test how things fail, not only how they work, and have someone who did not write the code try to
break it.
