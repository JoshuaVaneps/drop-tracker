import { aniqi } from './aniqi/reader.js'
import { fabletics } from './fabletics/reader.js'
import type { MailReader } from './reader.js'

/** Every retailer whose mail we read. A new one also needs `docs/sources/<slug>.md` and the contract tests. */
export const mailReaders: readonly MailReader[] = [fabletics, aniqi]
