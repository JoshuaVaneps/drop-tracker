import { useEffect, useState } from 'react'
import { statusSchema } from '@drop-tracker/domain'
import type { Status } from '@drop-tracker/domain'

type View = 'loading' | 'unreachable' | Status

/** One route to prove the path. TanStack Query takes over fetching in P6. */
export function HomePage() {
  const [view, setView] = useState<View>('loading')

  useEffect(() => {
    const abort = new AbortController()
    fetch('/api/v1/status', { signal: abort.signal })
      .then(async (res) => statusSchema.parse(await res.json()))
      .then(setView)
      .catch(() => {
        if (!abort.signal.aborted) setView('unreachable')
      })
    return () => {
      abort.abort()
    }
  }, [])

  return (
    <main>
      <h1>Drop Tracker</h1>
      <p role="status">
        {view === 'loading' && 'Checking the API'}
        {view === 'unreachable' && 'API: unreachable'}
        {typeof view === 'object' && `API: up. Database: ${view.database}`}
      </p>
    </main>
  )
}
