# 0006 htmlparser2 and css-select instead of Cheerio

Status: accepted, 2026-12-31. Rules: ARCH-3, DEP-1. Changes section 4 of the plan. Checked again on 2027-01-01, when retailer
email was added: Cheerio 1.2.0 is still the newest and still has the old parsers, and email is HTML we do not control either.

**Decision.** `packages/adapters` reads pages with `htmlparser2`, `css-select` and `domutils`, at current versions.

**Why.** Cheerio 1.2.0 depends on older releases of these with known high-severity denial-of-service flaws, and the pages come from
sites we do not control. The fixed releases are major versions ahead of what Cheerio accepts.

**Rejected.** Forcing newer versions under Cheerio: untested by its authors. Accepting the risk: this is the one place it is real.

**Cost.** A less convenient interface, kept behind the adapter. Look again if Cheerio updates.
