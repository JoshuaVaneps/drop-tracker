import type { MailReader } from '../reader.js'

export const fabletics: MailReader = {
  retailer: 'fabletics',
  parserVersion: '1',
  senders: [
    { from: 'emails.fabletics.com', signedBy: ['emails.fabletics.com'] },
    { from: 'stores.fabletics.com', signedBy: ['stores.fabletics.com'] },
  ],
  addresses: { hosts: ['www.fabletics.com'] },
}
