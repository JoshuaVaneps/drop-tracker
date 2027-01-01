> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

## 01 | Product scope and acceptance criteria

### Goal and user journey
Joshua signs in privately, selects approved retailer sources, categories, product/colorway/restock event types, supported sizes, and verified email alerts. The monitoring worker runs on its own schedule even if the site is closed. Every validated change enters a feed; matching rules cause alert delivery. The dashboard displays latest successful scan, freshness, errors, and delivery history.

### MVP and portfolio boundary
| Feature | Initial private release | Later |
| --- | --- | --- |
| Retailers | One approved Fabletics source | Nike, New Balance, UGG, more adapters |
| Events | New product; new colorway if stable ID; restock only if actual inventory exposed | Price change, upcoming official announcements |
| Alerts | Verified email, dashboard feed | Discord, web push, digest, SMS with opt-in |
| Users | Private invite-only account; operator vs user roles; test second account | Shared invitations, quotas and broader support |
| Monitoring | 30-minute nominal interval or slower permitted minimum | 5-15 minutes only if approved and justified |
| Deployment | Local development -> AWS dev -> AWS staging capstone release | Optional persistent production after explicit cost approval |

### Product semantics
- A new product is a previously unseen stable retailer/market product ID; new colorway is a distinct stable color ID for an existing product. No notices for listing reorder, name/price edit or temporary outage.
- Restock requires a fresh, previously confirmed OOS observation then confirmed in-stock for the identical variant. Unknown or absent != OOS. Reject stale or incomplete evidence.
- Initial valid complete scan establishes silent baseline. Do not email all historical items on watch creation; allow an explicit test message. First seen is observation time, not retailer publish time.
- Initial region US, currency USD; differentiate member vs public prices and locales. Optionally supported stock/size capability must be explicit. Do not guess inventory or assume Fabletics provides permitted access.
- Only approved public/authorized source use, no access control or automation restriction bypass. All production scans and sends default disabled until expressly approved.

### Release gate
- [ ] Source permission, sample fixtures, identity and inventory capability verified; approved cadence registered.
- [ ] Silent baseline -> fixture new product -> exactly one durable event/delivery per recipient/channel, repeat identical scans -> no duplicate.
- [ ] Failed/partial or unknown inventory does not yield a restock. Retry/restart safely; old worker lease cannot commit a stale result.
- [ ] Private sign-in, role enforcement and two-user isolation work. Dashboard, monitors, event feed, settings and test alert work end to end.
- [ ] CI tests, quality audit, AWS staged deployment, Terraform evidence, Kubernetes evidence, cost review and tested backup/rollback complete; actual desk review required for capstone credit.
