# What P3-01 taught

## 1. What did we implement?

The door that all retailer data comes through, in `packages/domain`. An email becomes an `Announcement`, a page becomes an
`Observation`, and either is checked before anything else sees it. Prices, addresses and names are put into one form, and each
event gets a key that is the same every time. The package's README lists everything it offers.

## 2. Why this way?

- **A reason instead of a crash.** Retailers will send surprising data. `check()` returns either the value or a sentence such as
  "items[0].release.on: must be a day such as 2027-01-08, without a time". TypeScript will not let you use the value before asking.
- **A date cannot claim too much.** "This Friday" has no time. A day has no field for one, so no code can invent midnight by
  accident and remind you at the wrong moment.
- **An email cannot claim stock.** An announcement has no stock field, and one that arrives with it is refused.
- **Prices are never multiplied.** In JavaScript `1.15 * 100` is `114.99999999999999`. Joining the digits as text has no such
  problem. Yen has no decimals and the Kuwaiti dinar has three, so the currency decides how many to expect.
- **"Looks the same" needs care.** Emails are padded with characters that show nothing. If they counted, a reminder would look like
  a new release, and you would be told twice. Going too far is worse: the first version took ".5 Mile Run" and "5 Mile Run" for one
  name, which would have hidden an alert. An independent review found both, while every test passed.
- **Each part of a key is encoded.** Without that, region `a/b` with product `c` and region `a` with product `b/c` would share a
  key. One of the two alerts would silently never be sent.

## 3. What alternatives exist?

- Throw an error for bad data. Shorter code, but nothing in the types reminds the caller that it can happen.
- A decimal library for prices. Right if we did arithmetic. We only store and compare.
- A list of tracking parameters to remove. We list the ones to keep instead, because no list of trackers is ever complete.
- Hash the keys. Short and even in length, but unreadable when you are looking for the reason an alert was not sent.

## 4. What are the trade-offs?

- Refusing what could mean two things, such as "39,95", means some correct prices are refused too. A missing price is better
  than a wrong one.
- Dropping unknown query parameters could make two products look like one, if a retailer puts the product in the query. Whoever
  writes that retailer's reader must name the parameter.
- A reason does not name a field that should not be there, because that name came from outside too. That makes it less helpful.
- One bad item refuses the whole reading. P3-02 and P3-04 decide what to do with the good ones.
- The types and the database columns are written separately. Only `MAX_PRICE_MINOR` is tied to the column's size, by a comment.

## 5. How would I troubleshoot it?

Read the reason: it names the field, and never contains the data, so it is safe in a log. To see the data itself, look at the
sample the reader was given.

**Cause a failure on purpose.** In `packages/domain/src/keys.ts`, change `encodeURIComponent(part)` to `part`. Guess how the
number of different keys will change, then run `pnpm exec vitest run --project node packages/domain`. Undo it with
`git restore packages/domain/src/keys.ts`.

## 6. What should I understand independently of this project?

- Generics: why `Reading<T>` can serve every source and still know what its items are.
- Discriminated unions, and "make impossible states impossible to write".
- The difference between a type, which disappears when the code runs, and a schema, which checks real data.
- Why computers cannot store 0.1 exactly.
- Idempotency keys: how a system can try twice and act once.

## 7. What interview questions could come from it?

- How would you store money, and why not as a decimal number?
- What does a generic give you that `any` does not?
- When would you return an error, and when would you throw it?
- How do you stop the same notification from being sent twice?
- How do you safely check that an address belongs to a certain site?

## In my own words

<!-- Joshua writes this. An agent leaves it empty and does not suggest text. -->
