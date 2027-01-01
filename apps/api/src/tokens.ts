import { JwtVerifier } from 'aws-jwt-verify'
import {
  JwksValidationError,
  JwkValidationError,
  JwtBaseError,
  WaitPeriodNotYetEndedJwkError,
} from 'aws-jwt-verify/error'
import { SimpleFetcher } from 'aws-jwt-verify/https'
import type { Fetcher } from 'aws-jwt-verify/https'
import { SimpleJwksCache } from 'aws-jwt-verify/jwk'
import { decomposeUnverifiedJwt } from 'aws-jwt-verify/jwt'
import { z } from 'zod'
import type { Actor } from '@drop-tracker/db'
import { roleSchema } from '@drop-tracker/domain'
import type { Role } from '@drop-tracker/domain'

/** Who is calling, as proved by their token. */
export interface Caller extends Actor {
  readonly roles: readonly Role[]
}

/** The token is missing, wrong or out of date. The caller has to sign in again. */
export class InvalidTokenError extends Error {}
/** The token could not be checked, because the issuer's keys could not be fetched. Signing in again will not help. */
export class KeysUnavailableError extends Error {}

export type VerifyToken = (token: string) => Promise<Caller>

export interface TokenSettings {
  issuer: string
  clientIds: readonly string[]
}

/**
 * Cognito's access tokens carry no audience. The client they were issued to is in `client_id`, and `token_use` tells them
 * from ID tokens, which say who someone is but give no permission to call an API.
 */
const claimsSchema = (clientIds: readonly string[]) =>
  z.object({
    sub: z.string().min(1),
    client_id: z.string().refine((id) => clientIds.includes(id)),
    token_use: z.literal('access'),
    exp: z.number(),
    'cognito:groups': z.array(z.string()).default([]),
  })

/** Checks signature, issuer and dates with the library, then the claims above. Tests pass their own `fetcher`. */
export function createTokenVerifier(
  settings: TokenSettings,
  fetcher: Fetcher = new SimpleFetcher(),
): VerifyToken {
  const { issuer, clientIds } = settings
  const jwksCache = new SimpleJwksCache({
    fetcher: {
      fetch: (uri) =>
        fetcher.fetch(uri).catch((error: unknown) => {
          throw new KeysUnavailableError('keys unavailable', { cause: error })
        }),
    },
  })
  const verifier = JwtVerifier.create(
    { issuer, audience: null, jwksUri: `${issuer}/.well-known/jwks.json` },
    { jwksCache },
  )
  const schema = claimsSchema(clientIds)

  return async (token) => {
    let payload: unknown
    try {
      // The library remembers a key for every issuer name it is shown, true or not, and never forgets one. Without this,
      // strangers with made-up names could fill the memory.
      if (decomposeUnverifiedJwt(token).payload.iss !== issuer) throw new InvalidTokenError('wrong issuer')
      payload = await verifier.verify(token)
    } catch (error) {
      if (error instanceof JwksValidationError || error instanceof JwkValidationError) {
        throw new KeysUnavailableError('keys unusable', { cause: error })
      }
      // An unknown key id makes the library wait 10 s before it asks for keys again. The key may be new and good.
      if (error instanceof WaitPeriodNotYetEndedJwkError) {
        throw new KeysUnavailableError('waiting to fetch keys', { cause: error })
      }
      if (error instanceof JwtBaseError) throw new InvalidTokenError('invalid token', { cause: error })
      throw error
    }
    const claims = schema.safeParse(payload)
    if (!claims.success) throw new InvalidTokenError('invalid claims')
    return {
      issuer,
      subject: claims.data.sub,
      roles: roleSchema.options.filter((role) => claims.data['cognito:groups'].includes(role)),
    }
  }
}
