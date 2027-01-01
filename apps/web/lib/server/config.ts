import 'server-only'
import { loadWebConfig } from '@drop-tracker/config'

/** Read on first use rather than at import, so a build needs no settings. */
export const webConfig = () => loadWebConfig(process.env)
