# Lesson: the plan's own versions would not install

The first plan listed good libraries and the commands to install them. Run as written, they fail. The revised plan then
pinned ESLint 9 for compatibility, and that was wrong too: by the time it was checked, version 9 was no longer supported.

The library planned for reading retailer pages, Cheerio, brought parsers with known denial-of-service flaws. Those pages
are exactly the input we do not control, so its newer building blocks are used directly.

**What to take from it:** a plan's claims about software expire. Check them when they are about to be used, by running
them, and write down what was found.
