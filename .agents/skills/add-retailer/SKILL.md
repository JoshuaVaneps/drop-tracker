---
name: add-retailer
description: Add a retailer source, from permission through fixtures, adapter and contract tests. Use when asked to support Fabletics, Nike, New Balance, UGG or any other source. Stops if the source is not approved.
---
<!-- Generated from method/ by method/sync.mjs. Edit the source, not this copy. -->

# Add a retailer

1. Open `docs/sources/<slug>.md`. **If it does not say `Status: approved`, stop.** Say what is missing. Offer to prepare the record from `docs/sources/TEMPLATE.md`: official feeds, terms, robots, cadence, ids, stock data. Do not request the retailer's product pages to find out.
2. Only Joshua sets `approved`. Letters and permissions stay in `private/`; the public record holds the conclusion and its date.
3. Read `docs/plan/07-monitoring.md`. Choose the official feed first, then static HTML. A browser only if approved and unavoidable.
4. Build fixtures by hand, with invented products that match the real shape. Do not commit copied pages or images.
5. Write the adapter in `packages/adapters/src/sources/<slug>/`, using `safeFetch` only. Stable ids come from the source; if there are none, the capability is unsupported. Never guess from a title.
6. Contract tests: known listing, pagination, reordered, renamed, new product, new color, out of stock to in stock, unknown stock, malformed, challenge page, 403, 429, timeout, truncated.
7. Leave the monitor disabled. A live dry run is Joshua's to start.
