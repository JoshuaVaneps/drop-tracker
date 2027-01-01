import path from 'node:path'
import type { NextConfig } from 'next'

const root = path.resolve(import.meta.dirname, '../..')

export default {
  poweredByHeader: false,
  // This repo has its own rules for agents. `next dev` would write a second set into apps/web/AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: { root },
  outputFileTracingRoot: root,
} satisfies NextConfig
