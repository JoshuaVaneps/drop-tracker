# Adapters

The only code that reads retailers' mail and pages (ARCH-3). Pages come in P3-03, and only from sources with an approved record.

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
