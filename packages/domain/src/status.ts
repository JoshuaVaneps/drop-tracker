import { z } from 'zod'

/** The answer of GET /api/v1/status. It says nothing an outsider could use. */
export const statusSchema = z.object({
  service: z.literal('api'),
  database: z.enum(['up', 'down']),
})
export type Status = z.infer<typeof statusSchema>
