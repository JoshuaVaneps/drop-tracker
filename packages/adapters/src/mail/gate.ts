import { accept, refuse } from '@drop-tracker/domain'
import type { Result } from '@drop-tracker/domain'
import type { MailHeader } from './source.js'

/** A domain a retailer writes from, and the domains that sign that mail. Both are read from real mail, never guessed. */
export interface Sender {
  from: string
  signedBy: readonly string[]
}

const SERVER = /^\s*mx\.google\.com\s*;\s*/
// One signature result as Gmail writes it. Anything else, such as a quote in an odd place, does not match.
const SIGNATURE =
  /dkim=(?<verdict>\w+)(?:\s+\([^()"]*\))?(?<details>(?:\s+header\.\w+=(?:"[\w+/=]*"|[^\s";()]+))*)\s*(?:;\s*|$)/y

const valuesOf = (headers: readonly MailHeader[], name: string): string[] =>
  headers.filter((header) => header.name.toLowerCase() === name).map(({ value }) => value)

function domainOf(from: string): string | undefined {
  const match =
    /^[^<>]*<[^<>@\s]+@([a-z0-9.-]+)>\s*$/i.exec(from) ?? /^\s*[^<>@\s,]+@([a-z0-9.-]+)\s*$/i.exec(from)
  return match?.[1]?.toLowerCase()
}

/**
 * The domains whose signature Gmail found valid. Gmail writes these first. What follows contains text the sender chose, such as its
 * bounce address, where a made-up "dkim=pass" could hide, so reading stops there.
 */
function signersIn(result: string): Result<readonly string[]> {
  const server = SERVER.exec(result)
  if (!server) return refuse('the first signature result is not from Gmail')
  const signers: string[] = []
  let at = server[0].length
  while (result.startsWith('dkim=', at)) {
    SIGNATURE.lastIndex = at
    const { verdict, details = '' } = SIGNATURE.exec(result)?.groups ?? {}
    if (verdict === undefined) return refuse('has a signature result we cannot read')
    at = SIGNATURE.lastIndex
    const signer = /\sheader\.[id]=(?:[^\s@]*@)?([a-z\d.-]+)(?=\s|$)/i.exec(details)?.[1]
    if (verdict === 'pass' && signer) signers.push(signer.toLowerCase())
  }
  return accept(signers)
}

/**
 * Whether a mail really is from one of these senders. Gmail puts its own result above everything the sender wrote, so only
 * the first result counts. A copy further down may be a forgery.
 */
export function checkSender(headers: readonly MailHeader[], senders: readonly Sender[]): Result<Sender> {
  const from = valuesOf(headers, 'from')
  const domain = from.length === 1 ? domainOf(from[0] ?? '') : undefined
  const sender = senders.find((known) => known.from === domain)
  if (!sender) return refuse('not from a recorded sender')
  const [result] = valuesOf(headers, 'authentication-results')
  if (result === undefined) return refuse('has no signature result')
  const signers = signersIn(result)
  if (!signers.ok) return signers
  return signers.value.some((signer) => sender.signedBy.includes(signer))
    ? accept(sender)
    : refuse('has no valid signature of a recorded sender')
}
