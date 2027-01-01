# P6 React single-page app

Status: planned
Capstones: FE-02, FE-03
Read: `docs/plan/10-frontend.md`, `docs/plan/CHANGES.md` (20 to 29)

A short brief. Write it in full, split into slices, when this milestone is next.

## Goal

A complete React app over the real API, tagged so it stands as its own capstone.

## Build

- First P6-01, the design in Figma (`work/P6-01/brief.md`). No screen is built until Joshua approves it
- Screens that match the approved design at 390, 1280 and 1920 wide, and still work at 375 and 768
- Four or more routes, among them the release calendar (change 25)
- Email shown as what it is: an announcement, never live stock (change 26)
- Shared components with Storybook stories, in `packages/ui`
- Browser state in Zustand, server data in TanStack Query
- Component and accessibility tests

## Not in this milestone

Server rendering (P7). Work on the SPA after the tag.

## Done when

The tagged commit installs, tests and runs on its own.
