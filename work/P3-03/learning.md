# What P3-03 taught

## 1. What did we implement?

The way from a shop's page to facts that `compareScan` can use. `safeFetch` reads one approved page. An adapter knows how one shop
builds its listing. `scanPage` joins the two, follows the pages of the listing, and decides whether to trust the result.
`nextAttempt` says when to ask again. All of it runs against the fake retailer on this machine. No real website is contacted.

## 2. Why this way?

- **A page may not choose where we go.** A redirect or a "next" link is text from outside. It could point to a router at home, or to the
  address where a cloud server keeps its passwords. This attack is called server-side request forgery (SSRF). So every address is
  checked against a short list, also after a redirect.
- **The address is checked, and then used.** A name can lead to a harmless address when we check it, and to a private one a moment later.
  We look it up once, check the answer, and connect to exactly that answer.
- **No switch for tests.** Tests need a shop on this machine, which the rules forbid. An "allow local addresses" setting could be left on
  by mistake. Tests hand in their own network instead, and the real code has nothing to switch.
- **A good answer can still be a wrong page.** A robot check, an empty list and the German shop all arrive with status 200. They are set
  aside for a person, and what we knew stays as it was.
- **Fetching never tries again by itself.** Two layers that both retry three times make nine requests. One place decides.
- **The wait after a failure depends on another rule.** "Out of stock" is believed for two and a half intervals. Our first version waited two
  intervals after one failure, so the next scan came after three, and a restock was lost without a trace. Each part was right alone. A
  review found it by running them together.
- **Small pages can be expensive.** Products written inside each other made our first version read the same text again at every level. A page of
  84 KB kept it busy for almost a minute. A time limit does not help, because the program cannot look at the clock while it calculates.
- **Approval is a rule of the database too.** A website source cannot be active without the date its policy was checked, whatever code
  tries to switch it on.

## 3. What alternatives exist?

- `fetch`, which is built in and shorter. It follows redirects itself, and gives no simple way to choose the address it connects to.
- A proxy that all outgoing requests must pass. Stronger, because it also covers code that forgets the rule. It is one more thing to run.
- A real browser, for shops that build their list with JavaScript. Much heavier, and it runs the shop's code.
- The shop's own data feed or API. Better than any page, if a shop offers one.

## 4. What are the trade-offs?

- If one page of a listing fails, the whole scan fails. That wastes the pages already read, and the next scan starts again.
- A shop that replaces most of its listing at once is set aside, although it may be real. A person has to look.
- "Has it changed?" is asked only about listings of one page. For longer ones, everything is read each time.
- A listing with more pages than we may read never gives a restock. It is shown as degraded, so that somebody notices.
- Compressed pages are not accepted. That costs traffic, and a small answer cannot grow into a huge one.
- The list of private addresses is written by hand, and new ranges are added to the internet now and then.

## 5. How would I troubleshoot it?

Start with the outcome. `failed` carries the kind of problem: `refused` is our own rule, `forbidden` and `rate-limited` are the shop's,
and `timeout` and `unreachable` are the network's. `quarantined` means that the page came and was not believed, with the reason.
`read` with `complete: false` has its reason in `warnings`.

**Cause a failure on purpose.** In `packages/adapters/src/safe-fetch.ts`, change `!addresses.every(isPublicAddress)` to
`!addresses.some(isPublicAddress)`. Guess which tests fail, then run `pnpm exec vitest run --project node packages/adapters`. Undo it
with `git restore packages/adapters/src/safe-fetch.ts`.

## 6. What should I understand independently of this project?

- What happens between typing an address and seeing a page: name lookup, connection, encryption, request, answer.
- Private address ranges, and why `169.254.169.254` matters in a cloud.
- Time of check and time of use: why a thing that was checked can be another thing when it is used.
- The status codes 200, 301, 304, 403, 429 and 503, and what a polite program does after each.
- Waiting longer after each failure, and why every layer that retries multiplies the requests.

## 7. What interview questions could come from it?

- What is SSRF, and how would you protect a service that fetches addresses it was given?
- Why is checking the host name not enough?
- A page that you read every day is suddenly empty, with status 200. What should your program do?
- How do ETag and `If-None-Match` work, and when are they no help?
- How would you let others add parsers without letting a bad one break everything?

## In my own words

<!-- Joshua writes this. An agent leaves it empty and does not suggest text. -->
