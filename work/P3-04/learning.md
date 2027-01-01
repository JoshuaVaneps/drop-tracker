# What P3-04 taught

## 1. What did we implement?

The path from an email to typed announcements, in `packages/adapters`. It checks who sent the mail before opening it, reads only what a
person would see, and looks for a drop, a restock or a sale. Fabletics and Aniqi each have a small reader. A fake inbox stands in for
Gmail until P4-06. The package's README shows each step and its file.

## 2. Why this way?

- **The sender is checked before the mail is opened.** Anyone can write "Fabletics" in the From line. What they cannot do is sign as
  Fabletics. Gmail checks the signature and adds its result at the top of the mail, so we trust only that first result.
- **A forger can add a result too.** So the reader accepts only the first one, only from Gmail, and only its leading signature
  entries. Text further along can be chosen by the sender.
- **Our first version refused every real email.** It rejected any quotation marks in Gmail's result, and Gmail puts them there. Every
  test passed, because we had invented the test data ourselves. One real sample showed it.
- **Most of the date code throws dates away.** The date library always answers, and guesses what is missing. It read "returns within 90
  days" as a release in April. We keep a date only when every part was written, and otherwise say "unknown" and keep the words.
- **Hidden text is removed.** Emails carry text a person never sees, for previews and for filters. Someone could hide an announcement there.
- **Links are never opened.** Many lead through a tracking page. Opening one tells the sender that you read the mail, and can even
  act for you, such as unsubscribing. We use only links that already name a page on the retailer's own site.
- **Something unknown is reported.** A mail that gives nothing gets a warning, and so does one we call personal although its subject
  reads like news. Otherwise a mistake would look the same as a quiet week.
- **The reader's name stays out.** Retailers write "Ada's exclusive drop". The name is removed when the mail or our private settings
  tell us what it is.
- **Long input must not take long.** One pattern, `/\/+$/`, needed minutes for a link of a million slashes, and the whole program waits
  meanwhile. A plain loop does the same work at once.
- **Two independent reviews found what our tests did not.** They tried ordinary wording, such as "40% off your entire order", which we
  had thrown away as a message about an order.

## 3. What alternatives exist?

- Ask an AI model to read the mail. It copes better with new layouts, but costs money per mail, can answer differently each time, and
  can be steered by text inside the mail.
- One set of CSS selectors per retailer. Exact, but breaks with each redesign, and both retailers redesign often.
- Check the signature ourselves. Possible, but Gmail has already done it, and we would have to get a security check right.
- `mailparser` for decoding. Well known, but it brings more packages and is meant for a server's full needs.

## 4. What are the trade-offs?

- Words are a rough guide. A new phrase for a drop will be missed until someone adds it.
- Preferring "unknown" means that some dates a person would understand are not used.
- Refusing every doubtful sender means that real mail is ignored if the retailer changes its sending domain. Ignored mail must be counted
  and shown, which P4-06 does.
- Twelve samples are few. They shaped the rules, so they do not prove that the rules work on the next mail.

## 5. How would I troubleshoot it?

`readMail` always gives a reason. "Ignored" means the sender check: look at the From line and the first `Authentication-Results` header.
"Read" with a warning, or "unreadable", means the layout: save the mail in `private/mail/` and run `node packages/adapters/scripts/read-samples.mjs`.

**Cause a failure on purpose.** In `packages/adapters/src/mail/dates.ts`, change `['ET', 'PT']` to `['ET']`. Think of a moment when
"today" is two different days in America, then run `pnpm exec vitest run --project node packages/adapters`. Undo it with
`git restore packages/adapters/src/mail/dates.ts`.

## 6. What should I understand independently of this project?

- What DKIM, SPF and DMARC each prove about an email, and what they do not.
- MIME: why one email holds several versions of the same message.
- Time zones: why a day is not a moment, and why an offset is not a zone.
- Regular expressions that take far too long on some inputs, and how to avoid them.
- Interfaces: how the same code runs on a fake inbox now and on Gmail later.

## 7. What interview questions could come from it?

- How do you know that an email really comes from the company it names?
- How do you handle input that an attacker may have written?
- What is a contract test, and when is it better than separate tests for each implementation?
- All tests pass and it fails on real data. How can that happen, and how do you prevent it?
- When should code say "I don't know" instead of giving its best guess?

## In my own words

<!-- Joshua writes this. An agent leaves it empty and does not suggest text. -->
