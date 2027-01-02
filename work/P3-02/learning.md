# What P3-02 taught

## 1. What did we implement?

`compareScan` in `packages/domain`. It takes what a page shows now and what we knew, and returns what to remember and what is news:
a new product, a new color or a restock. It is the website path. It runs on invented data, and no retailer's website is contacted.

## 2. Why this way?

- **Doubt is never news.** For emails we chose two alerts over none. For pages it is the other way round: a page is read every half hour,
  so what is missed now is usually seen next time, while a parser mistake could send a hundred false alerts at once.
- **Missing is not sold out.** A page that fails halfway shows fewer products. If missing meant sold out, the next good scan would look
  like a restock of everything.
- **Two times for each size.** When we last saw it, and when its stock was last certain. "Out of stock" from last week proves nothing
  about today, so it has to be recent before its return is news.
- **The first scan is silent.** Everything on it is new to us, and nothing on it is new.
- **Colors wait for a complete scan.** A partial scan may show one of three colors. The other two would look new the next time.
- **One page does not silence another.** The pages of a retailer share what is known. If a page that may not tell also stored what it
  saw, the other page would find nothing new, and nobody would ever hear of it. Our first version did this in three ways, and its tests
  used only one page at a time. A review found it.
- **No guessing which color is meant.** A size may be listed without the id of its color. Our first fix gave it to the only color that
  had the size, and a second look showed that this writes the stock of one color onto another.

## 3. What alternatives exist?

- Save each page as text and compare the texts. Very simple, and every banner or price would be a change.
- Compare only with the scan before. It needs no memory, and one failed scan would make everything new again.
- Let the database find the differences in SQL. Fast for huge catalogs, and much harder to test.
- Ask for two scans that agree before telling anything. Fewer false alerts, and every alert comes one interval later.

## 4. What are the trade-offs?

- If a page can never be read completely, it never tells of a restock, and never gets a baseline.
- A restock during a long outage is not told.
- A product that a second page shows first, in its first complete scan, is never news. The same goes for a color, the first time that
  page lists its product in full.
- A page that gives its colors no id cannot tell of a restock once another listing has the same size with an id.
- The whole catalog of a retailer is in memory during a comparison. That is fine for thousands of products, and not for millions.

## 5. How would I troubleshoot it?

For a missing restock, look at the size. `availability` must have been `OUT_OF_STOCK`, and `lastConfirmedAt` must be recent. If
`lastObservedAt` moves and `lastConfirmedAt` does not, the scans are partial, or the source does not say what is in stock, or it was the first scan of a second page
and it disagreed.

**Cause a failure on purpose.** In `packages/domain/src/compare-scan.ts`, remove the line `scan.complete &&` above
`hasReliableStock &&`. Guess which scenarios fail, then run `pnpm exec vitest run --project node packages/domain`. Undo it with
`git restore packages/domain/src/compare-scan.ts`.

## 6. What should I understand independently of this project?

- The difference between "no" and "I don't know", and why a system should store them differently.
- State machines: which changes are allowed, and which one is worth telling.
- Idempotency: why doing the same thing twice must give the same result as doing it once.
- Why a `Map` by id beats searching a list each time, and what that does to the speed.
- Checking a program against a second, simpler one in a random test.

## 7. What interview questions could come from it?

- How would you find out that a product is back in stock from pages that sometimes fail?
- What is the difference between null, unknown and false? Give a case where mixing them up costs something.
- How would you start monitoring something without alerting about everything that is already there?
- Two sources describe the same thing and disagree. What do you store?
- How do you test code whose bugs only show after a certain order of events?

## In my own words

<!-- Joshua writes this. An agent leaves it empty and does not suggest text. -->
