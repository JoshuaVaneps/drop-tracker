# 0009 The inbox is read through the Gmail API, read-only, by asking

Status: accepted, 2027-01-01. Rules: ARCH-3, SEC-1, SRC-1.

**Decision.** The worker asks Gmail every few minutes what is new, with permission to read and nothing else.

- **Access.** The Google Cloud project belongs to the inbox's own account and uses Personal mode. Joshua creates it and gives
  consent. No agent sees the password or the token.
- **Library.** `@googleapis/gmail`, not `googleapis`: the same code from Google, 1 MB instead of 246 MB.
- **Trust.** Only mail from a retailer's recorded sending domain is opened, and only when Gmail's own check of the sender's
  signature passed. The rest is never opened.
- **Content.** Mail is untrusted input. No link is followed and no image is loaded: both tell the sender about us, and a link
  could lead anywhere. Bodies are not stored. We keep the message id, so a mail can be read again after a parser is fixed.

**Why.** Personal mode needs no review by Google and no new consent every 7 days, which an app in "Testing" does. It fits exactly
one account, which is what we have. Asking needs no public address, and Google's push messages can be lost, so we would have to
ask as well.

**Rejected.** IMAP with an app password: it can also change and delete mail. Forwarding to a service that calls us: one more
company reads the mail. Push through Pub/Sub: more parts, to save a few minutes.

**Cost.** Permission to read is still permission to read everything in the inbox, and Google offers nothing narrower that
includes the text. So the inbox must never be the recovery address of another account. Personal mode cannot be changed later: a
version for more people would need a new project and Google's review. Changing the password cancels the token.

Sources, read 2027-01-01: [audience and Personal mode](https://support.google.com/cloud/answer/15549945),
[token expiry](https://developers.google.com/identity/protocols/oauth2),
[scopes](https://developers.google.com/workspace/gmail/api/auth/scopes),
[push](https://developers.google.com/workspace/gmail/api/guides/push).
