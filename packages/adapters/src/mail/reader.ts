import type { AddressRules } from '@drop-tracker/domain'
import type { Sender } from './gate.js'
import type { Message } from './message.js'

/** What is special about one retailer's mail. The rest is shared. */
export interface MailReader {
  retailer: string
  /** Changes when the same mail may be read differently, so that it can be read again. */
  parserVersion: string
  senders: readonly Sender[]
  addresses: AddressRules
  /** Why a mail is for one person and announces nothing, where only this retailer's mail shows it. */
  personalReason?: (message: Message) => string | undefined
}
