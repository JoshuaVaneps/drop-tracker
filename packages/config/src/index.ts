import { z } from 'zod'

/** Every setting, validated once at start-up. Callers pass the environment in, so tests need no globals. */

type Env = Readonly<Record<string, string | undefined>>

const port = z.coerce.number().int().min(1).max(65_535)
const urlOf = (protocol: RegExp) => z.url({ protocol })
const host = z.string().min(1).default('127.0.0.1')

// Each service has its own database role, so each has its own address.
const postgres = urlOf(/^postgres(ql)?$/)

/** An address of an Amazon Cognito user pool, the only sign-in system real people use. */
const COGNITO = /^https:\/\/cognito-idp\.[a-z0-9-]+\.amazonaws\.com\/[\w-]+$/

/**
 * Trusting a test issuer in the cloud would let anyone who has its key be anyone. So it takes a second setting, and works
 * only while the API listens to this machine alone, which no cloud service does. NODE_ENV is a third check, not the only one.
 */
const apiSchema = z
  .object({
    API_PORT: port,
    HOST: host,
    API_DATABASE_URL: postgres,
    AUTH_ISSUER: z.url({ protocol: /^https$/ }),
    AUTH_CLIENT_IDS: z
      .string()
      .transform((list) => list.split(',').map((id) => id.trim()))
      .pipe(z.array(z.string().min(1)).min(1)),
    AUTH_ALLOW_TEST_ISSUER: z.stringbool().default(false),
    NODE_ENV: z.string().optional(),
  })
  .refine(
    (c) =>
      COGNITO.test(c.AUTH_ISSUER) ||
      (c.AUTH_ALLOW_TEST_ISSUER && c.HOST === '127.0.0.1' && c.NODE_ENV !== 'production'),
    {
      path: ['AUTH_ISSUER'],
    },
  )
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
