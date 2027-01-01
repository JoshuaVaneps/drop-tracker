import type { MailReader } from '../reader.js'

export const aniqi: MailReader = {
  retailer: 'aniqi',
  parserVersion: '1',
  senders: [
    { from: 'aniqi.com', signedBy: ['aniqi.com', 'send.aniqi.com'] },
    { from: 'aniqistudios.com', signedBy: ['aniqistudios.com', 'send.aniqistudios.com'] },
  ],
  addresses: { hosts: ['aniqi.com', 'www.aniqi.com', 'aniqistudios.com', 'www.aniqistudios.com'] },
  // Their mail service marks what it sends by itself to one person, such as a cart reminder. A campaign has no such mark.
  personalReason: ({ headers }) =>
    headers.has('x-kmail-flow') ? 'sent automatically to one person' : undefined,
}
