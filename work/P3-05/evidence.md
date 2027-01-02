# Evidence for P3-05

| Criterion                                                     | Test or command                                                                        | Commit    | CI run                                                                               |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------ |
| Mail from before the connection gives no alert (SCN-33)       | `compare.test.ts`                                                                      | `9900e96` | [53222718597](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53222718597) |
| A reminder is silent, and a changed date is news (SCN-35)     | `compare.test.ts`                                                                      | `9900e96` | [53222718597](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53222718597) |
| No email changes known stock (SCN-38)                         | `compare.test.ts`; the event checks in `announcements.int.test.ts`                     | `9900e96` | [53222718597](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53222718597) |
| Comparing again gives no second event                         | `compare.test.ts`: 400 random inboxes, each read three times                           | `9900e96` | [53222718597](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53222718597) |
| The database refuses a second message or announcement         | `announcements.int.test.ts`, also with two writers at once                             | `9900e96` | [53222718597](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53222718597) |
| The migration keeps every stored row                          | `upgrade.int.test.ts`: a row in every P2 table, before and after                       | `9900e96` | [53222718597](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53222718597) |
| No column of the new tables has room for the text of an email | `announcements.int.test.ts` lists every text column, and tries to put too much in each | `9900e96` | [53222718597](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53222718597) |

30 rules of the comparison were also broken on purpose, one at a time, and every break makes a test fail.

Two independent reviews then found mistakes that no break could show, because the rule itself was wrong: a date moved by one day gave
no alert, a weekly mail was lost when it came a minute early, and a sale that went from 50% to 20% and back gave a false alert. Each
is fixed and has a test.

## What later slices need to know

- **P4-03:** a rule has no column yet for the smallest sale that alerts (change 30). A `BIGGER_SALE` event exists so that a sale which
  grows past that limit is not missed.
- **P3-02:** always make the event, also when an email told the same. Joining is for each person, in P4-03 (SCN-43).
- **P4-05:** compare one mail at a time, oldest first, and store its message, announcements and events in one transaction. If the
  database refuses a copy, another job was first: read again what is known.
- **P4-05, too:** `payload` of an event is JSON without a limit, and the API can read it. Give it a strict schema, without words from
  the mail.
- **P4-03, too:** an event names a monitor and a retailer, and nothing makes them agree. Decide which of the two a rule follows.
- **P4-05, too:** set `announcementKind` on the event, the same as the announcement's. The database refuses any other.
- **P5:** the API may not read `firstMessageId`, so its queries need `omit`. Also the shape of an announcement in the API. `eventDtoSchema` is for products only.

## What this does not show

- Anything being stored by the app. The tables are tested, and P4-05 writes to them.
- That five days, and one day after the release, are the right lengths. They are choices, in two constants.
- A weekly mail without a date, when the one before named a date about a week ahead. It counts as a reminder of that date.
- Two jobs reading two different mails about the same release at the same moment. P4-05 has to prevent or repair that.
