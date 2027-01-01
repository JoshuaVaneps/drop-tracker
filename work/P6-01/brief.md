# P6-01 Design the screens in Figma

Status: planned
Capstones: FE-02
Read: `docs/plan/10-frontend.md` (routes, status words, accessibility), `docs/plan/CHANGES.md` (20 to 30), the API from P5

## Goal

Every screen is designed in Figma, for phone, laptop and desktop, and approved by Joshua. It comes after P5, so the screens show what
the API really returns, and before any screen is built.

## Needs Joshua first

- A Figma file in Joshua's own account, not an employer's, and the Figma connector signed in to that same account.

## The look Joshua asked for

Chosen on 2027-01-01, as a feeling to aim for and not as something to copy:

- **Nike:** confident type, strong contrast, the product first.
- **Apple:** calm, plenty of space, one clear thing to do on each screen.
- **Late Rally,** the table tennis example in Taste Skill's README: two bold flat colors with an off-white, large slanted
  lettering, and a friendly drawn character.

They pull in different directions. A starting point: Apple's calm for the lists and settings, Nike's type for names and headings,
and Late Rally's color and drawing where the app has room for them, such as sign in, empty states and a new drop. No logo, font,
picture or character of theirs is used.

## Build

1. **The skill.** Taste Skill (https://github.com/Leonxlnx/taste-skill, MIT) gives the visual direction. Use its compact package, which
   has no automatic hook, and not the full copy of about 110 MB. Pin the version, check its published checksum, read what changed
   since 2.6.0, and add it in a pull request of its own (METHOD-1).
2. **Direction.** Two or three different looks for one screen, the dashboard. Joshua picks one.
3. **Foundations in Figma.** Colors, type, spacing and corners as Figma variables with the names the code will use. Then the shared
   parts: navigation, retailer card, alert card, rule form, status badge, and the empty, loading and error states.
4. **Screens,** each at 390, 1280 and 1920 wide:
   - sign in; dashboard; release calendar; alerts; one alert
   - sources; one source with its rules; notification settings; operator page
5. **Flows.** Clickable, for two tasks: open an alert from a phone, and switch off sale alerts for one retailer.

The skill is written for building web pages and does not know Figma. It decides the direction, and the Figma tools draw it. Follow
its dashboard advice, not its advice for marketing sites. Where it disagrees with this repo's rules or the plan, those win.

## Prove

| Criterion                                                                          | Test or command                                         |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Every route in the plan, and the release calendar, has a frame at all three widths | A table in `evidence.md`                                |
| Text and controls have enough contrast, and no meaning rests on color alone        | Contrast of each color pair, measured, in `evidence.md` |
| Every state is drawn: empty, loading, error, late source, lost inbox access        | The same table                                          |
| An email is shown as an announcement, never as live stock                          | Review against ADR 0010                                 |
| Joshua approves the design                                                         | Recorded by Joshua, with the date, before P6-02 starts  |

Sample data is invented (TEST-2), with no retailer's logo or pictures. The Figma link goes in the repo only if Joshua says so.

## Not in this slice

Code for any screen (P6-02 on). Animation beyond simple transitions. A marketing page.

## Done when

The table above holds, pictures of the approved screens are kept for the final deck, and `learning.md` and `evidence.md` are complete.
