# @drop-tracker/domain

The rules of Drop Tracker, as types, schemas and pure functions. No network, database, clock or randomness (ARCH-4): what a
function needs is passed in, so the same input always gives the same answer.

Everything is imported from `@drop-tracker/domain`. Types are inferred from the schemas, so the two cannot disagree.

## Reading outside data

Nothing from a retailer is used before it has passed one of these.

```ts
import { check, mailResultSchema } from '@drop-tracker/domain'

const result = check(mailResultSchema, whatTheReaderFound)
if (!result.ok) return setAside(result.reason) // "items[0].release.on: must be a day such as 2027-01-08, without a time"
result.value.items // Announcement[]
```

| Name                                                                                              | What it is for                                                |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `check`                                                                                           | Outside data against a schema, giving a `Result`              |
| `accept`, `refuse`                                                                                | Make a `Result<T>`: a value, or a reason                      |
| `readingSchema`                                                                                   | One reading of any source, for any kind of item: `Reading<T>` |
| `scanResultSchema`, `observationSchema`, `observedVariantSchema`                                  | Products and stock seen on a page                             |
| `mailResultSchema`, `announcementSchema`, `announcementKindSchema`, `saleSchema`, `releaseSchema` | What an email announces, and how exactly its date is known    |

## Making values the same

| Name                                                    | What it is for                                                                |
| ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `parsePrice`                                            | "$1,299.00" to 129900, without rounding. Refuses what could mean two things   |
| `currencySchema`, `priceMinorSchema`, `MAX_PRICE_MINOR` | The currencies and amounts we accept                                          |
| `canonicalAddress`                                      | One address for one product, on the retailer's own hosts, without tracking    |
| `httpsUrlSchema`                                        | An https address, as a browser would send it. Does not check whose site it is |
| `cleanText`, `textSchema`                               | Text to show: no invisible characters, no runs of spaces                      |
| `comparableName`                                        | Whether two announcements have the same name. Never shown                     |
| `sourceIdSchema`, `slugSchema`                          | A source's id, kept exactly as it came; our short name for a retailer         |

A reader passes every product address through `canonicalAddress` with its retailer's hosts before building an observation or an
announcement. The schemas cannot do it, because only the reader knows the hosts.

## Event keys

The database accepts each key once. Retrying gives the same key, and two different events never share one.

| Name              | One key for each                                                   |
| ----------------- | ------------------------------------------------------------------ |
| `newProductKey`   | product in a region                                                |
| `newColorKey`     | color of a product                                                 |
| `restockKey`      | return to stock of one variant                                     |
| `announcementKey` | first word of an announcement, each new date, and each bigger sale |

## News or a reminder

| Name                  | What it is for                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------- |
| `compareAnnouncement` | One announcement from an email against the known ones: what to remember, and whether it is news |
| `wasAnnounced`        | Whether an email already told about what a website shows now                                    |
| `NAMELESS`            | What to call a release without a name. Two of these are never the same release                  |

The same name means the same release for a week after the first email, or after the release date if that is later.

## Shared with the API and the web apps

`productEventTypeSchema`, `announcementEventTypeSchema`, `eventTypeSchema`, `availabilitySchema`, `watchRuleInputSchema`, `eventDtoSchema`, `meSchema`, `roleSchema`, `statusSchema`.
