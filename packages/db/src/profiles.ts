import type { ActorTransaction } from './actor.js'
import { client } from './database.js'

export interface OwnProfile {
  id: string
  timezone: string
}

/** The profile of the person the transaction acts for. */
export function getOwnProfile(tx: ActorTransaction): Promise<OwnProfile> {
  return tx[client].profile.findUniqueOrThrow({
    where: { id: tx.userId },
    select: { id: true, timezone: true },
  })
}
