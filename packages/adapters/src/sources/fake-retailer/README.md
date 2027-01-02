# Reading the fake retailer

The shop in `packages/testing/src/fake-retailer.ts` (S01). It shows how an adapter is written, and lets the whole path run without a
real website.

- **Listing:** `/new-arrivals`, twelve entries a page, with a `rel="next"` link. One entry is one color of one product.
- **Ids:** `data-product`, `data-color` and `data-variant`. They never change.
- **Stock:** `data-stock` on each size, as `in`, `out` or `unknown`. Any other word refuses the page.
- **Whole or not:** `data-total` on `<main>` says how many entries there are.
- **Place:** `lang="en-US"`, prices in US dollars. Another language or currency refuses the page.
- **Host:** `shop.example`. No such website can exist. Tests connect it to the shop on this machine with `networkTo`.
