import type { PageOutcome } from './scan-page.js'

export interface NextAttempt {
  /** What people see, in the words of `MonitorHealth`. Undefined leaves it, and the counts, as they were. */
  health: 'HEALTHY' | 'DEGRADED' | 'PAUSED' | undefined
  /** How long to wait, or undefined when a person has to start it again. */
  waitMs: number | undefined
}

const DAY_MS = 24 * 3_600_000
/** A page we do not understand may be asking us to leave. */
const MAX_DOUBTFUL = 3

export interface Attempts {
  intervalMs: number
  /** Failed or set aside without one good scan between them, this one included. */
  failuresInARow: number
  /** Of those, how many were set aside one after the other, this one included. */
  doubtsInARow: number
}

/**
 * When to ask a website again. A refusal is an answer, so after one we stop. The first failure waits one interval, because what is known
 * about stock is too old after two and a half. Each further one doubles the wait, up to a day.
 */
export function nextAttempt(
  outcome: PageOutcome,
  { intervalMs, failuresInARow, doubtsInARow }: Attempts,
): NextAttempt {
  const paused: NextAttempt = { health: 'PAUSED', waitMs: undefined }
  const longer = Math.max(intervalMs, Math.min(intervalMs * 2 ** (failuresInARow - 1), DAY_MS))
  switch (outcome.outcome) {
    case 'read':
      // It was not the whole listing. Then no restock can be told, and somebody should know.
      return { health: outcome.scan.complete ? 'HEALTHY' : 'DEGRADED', waitMs: intervalMs }
    case 'unchanged':
      return { health: 'HEALTHY', waitMs: intervalMs }
    case 'not-approved':
      return paused
    case 'quarantined':
      return doubtsInARow >= MAX_DOUBTFUL ? paused : { health: 'DEGRADED', waitMs: longer }
    case 'failed':
      if (outcome.problem === 'stopped') return { health: undefined, waitMs: intervalMs }
      if (outcome.problem === 'forbidden' || outcome.problem === 'refused') return paused
      return { health: 'DEGRADED', waitMs: Math.max(longer, outcome.retryAfterMs ?? 0) }
  }
}
