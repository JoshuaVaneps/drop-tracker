# Decisions

One page each: the choice, why, what was rejected, and what it costs. Add one when a choice is hard to reverse or someone
will ask about it. A decision that changes gets a new record, and the old one says which.

| Id                                          | Decision                                                      |
| ------------------------------------------- | ------------------------------------------------------------- |
| [0001](0001-separate-api.md)                | A separate Express API behind the Next.js web app             |
| [0002](0002-postgres-is-the-truth.md)       | Postgres is the truth; the queue can be lost                  |
| [0003](0003-fake-retailer-first.md)         | Build against a fake retailer                                 |
| [0004](0004-shared-method-thin-adapters.md) | One set of agent rules, with a thin adapter per tool          |
| [0005](0005-aws-holds-the-gate.md)          | AWS, not GitHub, authorizes spending                          |
| [0006](0006-current-html-parsers.md)        | htmlparser2 and css-select instead of Cheerio                 |
| [0007](0007-public-repo.md)                 | The repo is public                                            |
| [0008](0008-retailer-email-first.md)        | Retailer email is the first live source                       |
| [0009](0009-read-only-inbox.md)             | The inbox is read through the Gmail API, read-only, by asking |
| [0010](0010-announcements-are-not-stock.md) | An announcement is not an observation of stock                |
