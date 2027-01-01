# Evidence for P3-04

The tests are in `packages/adapters/src/mail` and `packages/testing/src/fake-inbox.test.ts`. The contract tests in `read-mail.test.ts`
run once for every retailer reader.

| Criterion                                                                   | Test or command                                                         | Commit  | CI run                                                                             |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------- |
| Mail from others is not opened (SCN-36)                                     | `gate.test.ts`, `read-mail.test.ts`                                     | 7c352dd | [PR 12 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53206273132) |
| An unknown layout is reported (SCN-37)                                      | `read-mail.test.ts`                                                     | 7c352dd | [PR 12 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53206273132) |
| A doubtful date stays unknown (SCN-39)                                      | `dates.test.ts`                                                         | 7c352dd | [PR 12 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53206273132) |
| A time with a zone is exact, and a day stays a day (SCN-40)                 | `dates.test.ts`                                                         | 7c352dd | [PR 12 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53206273132) |
| No link or image is requested (SCN-44)                                      | `read-mail.test.ts`                                                     | 7c352dd | [PR 12 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53206273132) |
| Orders, cart reminders and personal codes announce nothing (SCN-47, SCN-50) | `read-mail.test.ts`                                                     | 7c352dd | [PR 12 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53206273132) |
| A forged signature result is not believed                                   | `SEC-1` tests in `gate.test.ts`                                         | 7c352dd | [PR 12 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53206273132) |
| A huge, deep or wrongly encoded mail ends safely                            | `ARCH-3` tests in `message.test.ts`                                     | 7c352dd | [PR 12 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53206273132) |
| Hidden text and foreign links do not reach an announcement                  | `message.test.ts`, `read-mail.test.ts`                                  | 7c352dd | [PR 12 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53206273132) |
| The real samples are read correctly                                         | `node packages/adapters/scripts/read-samples.mjs`, on Joshua's computer | c4e73b9 | local only                                                                         |

## The real samples

Twelve emails, six from each retailer, read on 2027-01-01. They stay out of the repo.

| Result                                              | Fabletics | Aniqi |
| --------------------------------------------------- | --------- | ----- |
| A drop, and no sale                                 | 1         | 2     |
| A drop and a sale                                   | 1         | 0     |
| A restock and a sale                                | 1         | 0     |
| Nothing: reminders, welcome offers, personal offers | 3         | 4     |

Only the two that came through Gmail can prove the sender check, and both passed it. The other ten came from another mail service.

71 protections were also broken on purpose, one at a time, and every break makes a test fail. Breaks that went unnoticed at first got
a test that only that protection can satisfy, or showed that the protection was not needed.

Two independent reviews then tried real wording and hostile mail. Neither found a way for a stranger to pass the sender check. They did
find, among others: a flat 50% sale read as "up to 50%" in one real sample, because of a menu entry; sale mails thrown away as messages
about an order; "midnight" read as noon; a link that stopped the program for minutes; and codes or names that could identify the reader.
Each is fixed, with a test.

## What P3-05 needs to know

- When only the reader's name would be left, the name is "New drop" or "Restock". Two of those are not the same release.
- A sale is often called only "50% off". That name comes back with every sale, so the same name means the same sale only for a limited time.
- The database has no columns yet for a sale's terms or for the page an announcement links to.
- One email can give two announcements.

## What this does not show

- A real drop or sale through the whole path. The two samples that came through Gmail were personal offers. P4-06 shows it.
- That Gmail always puts its own result first. P4-06 must check this on the real inbox before anything is trusted.
- Hidden text that only a `<style>` block hides, or that has the color of its background. Only the retailer itself could send it.
- A reader's name that neither the mail nor our settings tell us.
- Reading the real inbox. That is P4-06.
- Alerts only above 30% off. The reader records the percentage; the rule comes in P4-03.
- That the next layout will be understood. It shows that an unknown one is reported.
