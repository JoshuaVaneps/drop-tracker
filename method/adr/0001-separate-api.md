# 0001 A separate Express API behind the Next.js web app

Status: accepted, 2026-12-31. Rules: ARCH-1, ARCH-2, ARCH-6.

**Decision.** Browsers talk only to the web app. Its server calls a separate Express API, which alone checks permissions and
reaches the database. The API records work for the worker and never does it.

**Why.** Permissions and business rules live in one place, whichever screen or job asks. The browser never holds a token.
The Node.js capstone needs an independent API.

**Rejected.** Next.js route handlers alone: simpler, and enough for a small product, but no proof for the capstone. NestJS or
GraphQL: more structure than this needs.

**Cost.** One more service to run, deploy and watch, and one more network hop per page.
