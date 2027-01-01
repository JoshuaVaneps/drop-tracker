import { client } from './database.js'
import type { Database } from './database.js'
import type { Prisma } from './generated/client.js'

/** A person the sign-in system has vouched for. Build one only from a verified token, never from request data. */
export interface Actor {
  readonly issuer: string
  readonly subject: string
  /** From the same token. The database checks them again where a role matters. */
  readonly roles: readonly string[]
}

/** A transaction that can only see and change one person's rows. Repository functions take one. */
export interface ActorTransaction {
  readonly [client]: Prisma.TransactionClient
  readonly userId: string
}

/**
 * Runs `work` in a transaction that acts for one person. The database filters every row by that person, so a query that
 * forgets to ask for "mine" still gets nothing else. Creates their profile on the first visit.
 */
export function withActor<T>(
  database: Database,
  actor: Actor,
  work: (tx: ActorTransaction) => Promise<T>,
): Promise<T> {
  const { issuer, subject, roles } = actor
  if (!issuer || !subject) return Promise.reject(new Error('An actor needs an issuer and a subject.'))

  return database[client].$transaction(async (tx) => {
    // `true` limits each setting to this transaction. Without it, the next request on this connection inherits it.
    await tx.$queryRaw`select set_config('app.issuer', ${issuer}, true), set_config('app.subject', ${subject}, true),
      set_config('app.roles', ${roles.join(',')}, true)`
    const identity = { issuer_cognitoSub: { issuer, cognitoSub: subject } }
    let profile = await tx.profile.findUnique({ where: identity, select: { id: true } })
    if (!profile) {
      // Two first visits at once: one insert wins, and both then find the same row.
      await tx.profile.createMany({ data: { issuer, cognitoSub: subject }, skipDuplicates: true })
      profile = await tx.profile.findUniqueOrThrow({ where: identity, select: { id: true } })
    }
    await tx.$queryRaw`select set_config('app.user_id', ${profile.id}, true)`
    return work({ [client]: tx, userId: profile.id })
  })
}
