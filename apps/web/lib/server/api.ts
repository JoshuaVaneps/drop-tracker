import 'server-only'
import { statusSchema } from '@drop-tracker/domain'
import type { Status } from '@drop-tracker/domain'
import { webConfig } from './config'

/** The API's status, or null when it cannot be reached or gives an answer we do not understand. */
export async function getStatus(): Promise<Status | null> {
  const { INTERNAL_API_URL } = webConfig()
  try {
    const res = await fetch(new URL('/api/v1/status', INTERNAL_API_URL), {
      cache: 'no-store',
      signal: AbortSignal.timeout(3_000),
    })
    return statusSchema.parse(await res.json())
  } catch {
    return null
  }
}
