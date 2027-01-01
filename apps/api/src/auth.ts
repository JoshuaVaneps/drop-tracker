import type { RequestHandler, Response } from 'express'
import type { Role } from '@drop-tracker/domain'
import { InvalidTokenError, KeysUnavailableError } from './tokens.js'
import type { Caller, VerifyToken } from './tokens.js'

const callers = new WeakMap<Response, Caller>()

/** The verified caller. Throws on a route that forgot requireRole(), so the mistake is a 500 and not an open door. */
export function callerOf(res: Response): Caller {
  const caller = callers.get(res)
  if (!caller) throw new Error('This route reads the caller without requireRole().')
  return caller
}

/**
 * Lets a request through only with a good token for someone who has one of `roles`. 401 means "sign in", 403 means
 * "signed in, but not allowed". Neither says what was wrong with a token.
 */
export function requireRole(verify: VerifyToken, ...roles: [Role, ...Role[]]): RequestHandler {
  return async (req, res, next) => {
    res.set('cache-control', 'no-store')
    const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(req.headers.authorization ?? '')?.[1]
    let caller: Caller
    try {
      if (!token) throw new InvalidTokenError('no bearer token')
      caller = await verify(token)
    } catch (error) {
      if (error instanceof InvalidTokenError) {
        res.status(401).set('www-authenticate', 'Bearer').json({ error: 'unauthenticated' })
        return
      }
      if (error instanceof KeysUnavailableError) {
        res.status(503).json({ error: 'sign_in_unavailable' })
        return
      }
      throw error
    }
    const allowed = roles.some((role) => caller.roles.includes(role))
    if (!allowed) {
      res.status(403).json({ error: 'forbidden' })
      return
    }
    callers.set(res, caller)
    next()
  }
}
