# Decision: prove dependencies before locking them

**Chosen:** install and build the whole planned stack in a throwaway folder, on Windows and Linux, before any app
relies on it. The result is in `docs/dependencies.md`; the script is `scripts/verify-deps.mjs`.

**Rejected:**

- _Install the latest of everything._ On 31 December 2026 that gave a Prisma 8 command line with a Prisma 7 client, and a
  TypeScript version the lint tools refuse.
- _Trust the version ranges in the registry._ They said the set should work. They could not say that five high-severity
  vulnerabilities came with it.
- _Fix problems as they appear._ Cheaper on day one, and paid for during whichever feature happens to hit them.

**Cost:** several minutes for each new package, and versions at least a week old.
