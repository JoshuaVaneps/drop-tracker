import { z } from 'zod'

/** What a signed-in person may do. OPERATOR adds control of sources; it does not include USER. */
export const roleSchema = z.enum(['USER', 'OPERATOR'])
export type Role = z.infer<typeof roleSchema>

/** The answer of GET /api/v1/me. */
export const meSchema = z.object({
  id: z.uuid(),
  timezone: z.string(),
  roles: z.array(roleSchema).min(1),
})
export type Me = z.infer<typeof meSchema>
