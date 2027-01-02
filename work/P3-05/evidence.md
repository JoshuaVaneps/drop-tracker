# Evidence for P3-05

| Criterion                                                  | Test or command                                                                                 | Commit  | CI run  |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------- | ------- |
| Mail from before the connection gives no alert (SCN-33)    | `compare.test.ts`                                                                               | pending | pending |
| A reminder is silent, and a changed date is news (SCN-35)  | `compare.test.ts`                                                                               | pending | pending |
| No email changes known stock (SCN-38)                      | `compare.test.ts`; the event checks in `announcements.int.test.ts`                              | pending | pending |
| An email and a website are joined by address only (SCN-43) | `compare.test.ts`                                                                               | pending | pending |
| Comparing again gives no second event                      | `compare.test.ts`: 400 random inboxes, each read three times                                    | pending | pending |
| The database refuses a second message or announcement      | `announcements.int.test.ts`, also with two writers at once                                      | pending | pending |
| The migration keeps every stored row                       | `upgrade.int.test.ts`: a row in every P2 table, before and after                                | pending | pending |
| No column holds the text of an email                       | `announcements.int.test.ts` lists every text column; names and words are at most 200 characters | pending | pending |

29 rules of the comparison were also broken on purpose, one at a time. Two breaks went unnoticed at first and got a test. Now every
break makes a test fail.

## What later slices need to know

- **P4-03:** a rule has no column yet for the smallest sale that alerts (change 30). A `BIGGER_SALE` event exists so that a sale which
  grows past that limit is not missed.
- **P3-02:** ask `wasAnnounced` before making an event, so that an email and a website give one alert.
- **P4-05:** compare one mail at a time, oldest first, and store its message, announcements and events in one transaction. If the
  database refuses a copy, another job was first: read again what is known.
- **P5:** the shape of an announcement in the API. `eventDtoSchema` is for products only.

## What this does not show

- Anything being stored by the app. The tables are tested, and P4-05 writes to them.
- That one week is the right length. It is a choice, in one constant.
- Two jobs reading two different mails about the same release at the same moment. P4-05 has to prevent or repair that.
