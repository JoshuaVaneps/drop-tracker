# Adapters

The only code that reads retailers' mail and pages (ARCH-3). Pages are read only from websites with an approved record, and there is none yet.

## Mail

```ts
const list = await source.listSince(position) // who wrote, and Gmail's verdict; nothing is opened
const outcome = await readMail(summary, { source, readers: mailReaders, now })
```

| Step                    | File                              | What it does                                                           |
| ----------------------- | --------------------------------- | ---------------------------------------------------------------------- |
| Where mail comes from   | `mail/source.ts`                  | An interface. The fake inbox today, Gmail in P4-06                     |
| Who sent it             | `mail/gate.ts`                    | A recorded sender, with a signature Gmail itself found valid           |
| What a person would see | `mail/message.ts`, `mail/html.ts` | Size limits, decoding, no hidden text. No link or picture is requested |
| When something happens  | `mail/dates.ts`                   | A date only when it is certain                                         |
| What is announced       | `mail/phrases.ts`                 | A drop or restock, and a sale. Cart reminders and orders give nothing  |
| One retailer's specials | `mail/fabletics`, `mail/aniqi`    | Senders, addresses, and how its mail is built                          |

`readMail` never throws because of what a mail contains. It says "ignored" (not opened), "unreadable" (someone should look) or "read".

To see what the readers make of the samples in `private/mail/`: `node scripts/read-samples.mjs` in this folder.

## Pages

```ts
const outcome = await scanPage(adapter, { now, validators, lastEntries })
const { health, waitMs } = nextAttempt(outcome, { intervalMs, failuresInARow, doubtsInARow })
```

| Step             | File                    | What it does                                                                                        |
| ---------------- | ----------------------- | --------------------------------------------------------------------------------------------------- |
| Reading one page | `safe-fetch.ts`         | Approved https addresses on the public internet only, with limits on size, type, time and redirects |
| Understanding it | `sources/<retailer>`    | One adapter for each shop, from HTML to products. It reads text and never makes a request           |
| Trusting it      | `pages/scan-page.ts`    | Follows the pages of a listing, and sets aside what is not the listing we know                      |
| Asking again     | `pages/next-attempt.ts` | Waits longer after each failure, and stops where a person has to look                               |
| Which are in use | `pages/adapters.ts`     | None. A website joins after its record in `docs/sources/` is approved (SRC-1)                       |

Only `read` carries products. `unchanged`, `failed`, `quarantined` and `not-approved` change nothing that is known. A new adapter must pass the
contract tests in `pages/scan-page.test.ts`.
