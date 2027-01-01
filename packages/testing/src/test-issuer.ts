import { exportJWK, generateKeyPair, SignJWT } from 'jose'

// STUB(S03) A sign-in system that exists only inside a test. It signs real tokens, shaped like Cognito's access tokens.

export interface TestIssuer {
  readonly issuer: string
  readonly clientId: string
  /** Stands in for downloading the issuer's public keys. Counts downloads, and fails while `down` is true. */
  readonly keys: { fetch(uri: string): Promise<ArrayBuffer>; requests: string[]; down: boolean }
  /** A good access token, unless the changes make it bad. A claim set to undefined is left out. */
  sign(claims?: Record<string, unknown>, options?: SignOptions): Promise<string>
  /** Replaces the key, as Cognito does now and then. Later tokens use the new one. */
  rotate(newKid: string): Promise<void>
}
export interface SignOptions {
  /** Seconds from now until the token expires. Negative for one that already has. */
  expiresIn?: number
  kid?: string
}

const ALGORITHM = 'RS256'

export async function createTestIssuer({
  issuer = 'https://issuer.example/test-pool',
  clientId = 'test-web-client',
  kid = 'test-key-1',
} = {}): Promise<TestIssuer> {
  const makeKey = async (id: string) => {
    const { publicKey, privateKey } = await generateKeyPair(ALGORITHM)
    const published = { ...(await exportJWK(publicKey)), kid: id, alg: ALGORITHM, use: 'sig' }
    return { id, privateKey, published }
  }
  let key = await makeKey(kid)
  const keys: TestIssuer['keys'] = {
    requests: [],
    down: false,
    fetch(uri) {
      keys.requests.push(uri)
      if (keys.down) return Promise.reject(new Error('The test issuer is down.'))
      return Promise.resolve(new TextEncoder().encode(JSON.stringify({ keys: [key.published] })).buffer)
    },
  }
  return {
    issuer,
    clientId,
    keys,
    sign(claims = {}, options = {}) {
      const now = Math.floor(Date.now() / 1000)
      const expiry = now + (options.expiresIn ?? 300)
      const payload = {
        sub: 'test-subject',
        iss: issuer,
        client_id: clientId,
        token_use: 'access',
        scope: 'openid',
        'cognito:groups': ['USER'],
        iat: Math.min(now, expiry - 300),
        exp: expiry,
        ...claims,
      }
      return new SignJWT(payload)
        .setProtectedHeader({ alg: ALGORITHM, kid: options.kid ?? key.id })
        .sign(key.privateKey)
    },
    async rotate(newKid) {
      key = await makeKey(newKid)
    },
  }
}
