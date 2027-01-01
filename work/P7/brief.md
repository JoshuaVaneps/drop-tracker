# P7 Next.js web app

Status: planned
Capstones: FE-05
Read: `docs/plan/06-backend-next.md`, `docs/plan/10-frontend.md`, `docs/plan/05-database-identity.md`

A short brief. Write it in full, split into slices, when this milestone is next.

## Goal

The app people use: pages rendered on the server, forms handled on the server, and tokens that never reach the browser.

## Build

- Server-rendered pages using the shared components, including the release calendar
- Sign-in with PKCE and a server-side session
- The `/api/v1` pass-through, with CSRF checks
- Caching decided page by page

## Not in this milestone

New product features.

## Done when

A search of browser storage, page source and network traffic finds no token. Private pages are never cached.
