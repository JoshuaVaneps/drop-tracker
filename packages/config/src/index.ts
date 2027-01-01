import { z } from 'zod'

/** Every setting, validated once at start-up. Callers pass the environment in, so tests need no globals. */

type Env = Readonly<Record<string, string | undefined>>

const port = z.coerce.number().int().min(1).max(65_535)
const urlOf = (protocol: RegExp) => z.url({ protocol })
const host = z.string().min(1).default('127.0.0.1')

// Each service has its own database role, so each has its own address.
const postgres = urlOf(/^postgres(ql)?$/)
const apiSchema = z.object({ API_PORT: port, HOST: host, API_DATABASE_URL: postgres })
const workerSchema = z.object({
  WORKER_PORT: port,
  HOST: host,
  WORKER_DATABASE_URL: postgres,
  QUEUE_REDIS_URL: urlOf(/^rediss?$/),
})
const webSchema = z.object({ INTERNAL_API_URL: urlOf(/^https?$/) })

export type ApiConfig = z.infer<typeof apiSchema>
export type WorkerConfig = z.infer<typeof workerSchema>
export type WebConfig = z.infer<typeof webSchema>

/** Names the bad settings but never their values, which may be secrets and would reach a log. */
function load<T>(schema: z.ZodType<T>, env: Env, service: string): T {
  const result = schema.safeParse(env)
  if (result.success) return result.data
  const names = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))]
  throw new Error(`${service} settings missing or invalid: ${names.join(', ')}. See .env.example.`)
}

export const loadApiConfig = (env: Env): ApiConfig => load(apiSchema, env, 'API')
export const loadWorkerConfig = (env: Env): WorkerConfig => load(workerSchema, env, 'Worker')
export const loadWebConfig = (env: Env): WebConfig => load(webSchema, env, 'Web')
