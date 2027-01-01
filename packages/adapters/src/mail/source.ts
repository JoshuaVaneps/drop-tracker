/** Where mail comes from. Knows nothing of Gmail, so the fake inbox and the real one are used the same way. */

export interface MailHeader {
  name: string
  value: string
}

/** What can be known about a mail without opening it. */
export interface MailSummary {
  id: string
  /** When the inbox received it, by the inbox's own clock. The sender writes the `Date` header, so it is not used. */
  receivedAt: string
  /** Top first, as the inbox gives them. The order matters: see `checkSender`. */
  headers: readonly MailHeader[]
}

export type MailList =
  | { status: 'ok'; mails: readonly MailSummary[]; position: string }
  /** The inbox no longer knows this position. Ask again without one, and everything recent is listed. */
  | { status: 'position-lost' }

export interface MailSource {
  /** What arrived after `position`, or everything recent without one. */
  listSince(position?: string): Promise<MailList>
  /** The whole mail, as it was sent. Only for a mail that passed `checkSender`. */
  open(id: string): Promise<Uint8Array>
}

/** The inbox refuses us. Trying again does not help; Joshua has to give access again. */
export class MailAccessError extends Error {
  override name = 'MailAccessError'
}
