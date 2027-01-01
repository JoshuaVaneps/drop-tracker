# P2-03 Test sign-in issuer and token checks

Status: in-progress
Capstones: BE-01
Read: `docs/plan/05-database-identity.md` (identity and session model), `docs/plan/11-security.md`

## Goal

The API can tell who is calling and refuse a bad token, tested with real signatures before Cognito exists.

## Build

- A test issuer in `packages/testing`, marked `STUB(S03)`: makes a key pair at start, publishes its public keys and signs
  tokens shaped like Cognito access tokens.
- Token verification in the API: signature, issuer, client, `token_use`, expiry and groups.
- `USER` and `OPERATOR` roles as middleware, passing a verified actor to `withActor()`.
- One small protected route, `GET /api/v1/me`, to prove the chain.

## Prove

| Criterion                                                                        | Test or command         |
| -------------------------------------------------------------------------------- | ----------------------- |
| No token, or an expired, altered, wrong-issuer or wrong-client one, gives 401    | API tests, one for each |
| An ID token is refused as an access token                                        | API test                |
| A valid token without the group gives 403                                        | API test                |
| The actor in the database is the token's subject, never a value from the request | Integration test        |
| The app will not start in production mode with the test issuer configured        | Config test             |

## Not in this slice

A login page, sessions or cookies (P7). Cognito itself (P13).

## Done when

The table above passes in CI, S03 is `active` in `STUBS.md`, and `learning.md` and `evidence.md` are complete. The
`security-reviewer` has read the diff.
