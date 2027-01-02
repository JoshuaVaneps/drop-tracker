import type { PageOutcome } from './scan-page.js'

export interface NextAttempt {
  /** What people see, in the words of `MonitorHealth`. */
  health: 'HEALTHY' | 'DEGRADED' | 'PAUSED'
  /** How long to wait, or undefined when a person has to start it again. */
  waitMs: number | undefined
}

const DAY_MS = 24 * 3_600_000
/** A page we do not understand may be asking us to leave. */
const MAX_DOUBTFUL = 3

/**
 * When to ask a website again. A refusal is an answer, so after one we stop. Otherwise each failure in a row doubles the wait, up to a
 * day. `failuresInARow` counts this one too.
 */
export function nextAttempt(
  outcome: PageOutcome,
  { intervalMs, failuresInARow }: { intervalMs: number; failuresInARow: number },
): NextAttempt {
  const paused: NextAttempt = { health: 'PAUSED', waitMs: undefined }
  const longer = Math.max(intervalMs, Math.min(intervalMs * 2 ** failuresInARow, DAY_MS))
  switch (outcome.outcome) {
    case 'read':
    case 'unchanged':
      return { health: 'HEALTHY', waitMs: intervalMs }
    case 'not-approved':
      return paused
    case 'quarantined':
      return failuresInARow >= MAX_DOUBTFUL ? paused : { health: 'DEGRADED', waitMs: longer }
    case 'failed':
      if (outcome.problem === 'forbidden' || outcome.problem === 'refused') return paused
      return { health: 'DEGRADED', waitMs: Math.max(longer, outcome.retryAfterMs ?? 0) }
  }
}
