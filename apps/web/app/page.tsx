import { getStatus } from '../lib/server/api'

// Live data for one person: rendered on each request and never cached.
export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const status = await getStatus()
  return (
    <main>
      <h1>Drop Tracker</h1>
      <ul>
        <li>API: {status ? 'up' : 'unreachable'}</li>
        <li>Database: {status ? status.database : 'unknown'}</li>
      </ul>
    </main>
  )
}
